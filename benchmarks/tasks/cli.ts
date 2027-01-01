/**
 * I compiti fissi di M2.
 *   npm run tasks -- run <train|validation> [--solver regole|fermo] [--seeds 5] [--out file]
 *   npm run tasks -- check <train|validation>                  ogni compito: il guasto si vede, chi sta fermo non passa, la soluzione nota sì
 *   npm run tasks -- new <train|validation> --seed N           rifà un gruppo pubblico
 *   npm run tasks -- holdout <cartella fuori dal repository>   crea l'esame finale, con un seme che nessuno vede
 *   npm run tasks -- exam <cartella> --because "motivo"        usa l'esame: dà solo i totali, e ne lascia traccia
 */
import { createHash, randomInt } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { seedProblem } from '../../agent-runtime/src/reserved.ts';
import { CONCEPTS, type Suite } from './concepts.ts';
import { makeTasks, MIX, taskProblem, type Task } from './make.ts';
import { idle, solve, SOLVERS, total, type Outcome } from './run.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const root = resolve(here, '../..');
export const suiteFile = (suite: Exclude<Suite, 'holdout'>): string => join(here, `${suite}.json`);
export const readSuite = (file: string): Task[] => JSON.parse(readFileSync(file, 'utf8')) as Task[];
export const fingerprint = (text: string): string => createHash('sha256').update(text.replaceAll('\r\n', '\n')).digest('hex');
/** L'esame non può stare dove lo leggono gli agenti, né finire su GitHub. */
export function outside(folder: string): string {
  const way = relative(root, resolve(folder));
  if (way === '' || (!way.startsWith('..') && !isAbsolute(way))) throw new Error('l’esame finale deve stare fuori dal repository');
  return resolve(folder);
}
const build = (suite: Suite, seed: number, log: (line: string) => void): string => {
  const problem = seedProblem(seed);
  if (problem) throw new Error(problem);
  return `${JSON.stringify(CONCEPTS[suite].flatMap((concept, index) => makeTasks(suite, concept, MIX[index as 0 | 1], seed + index, log)))}\n`;
};
async function work(tasks: Task[], solver: string, seeds: number): Promise<Outcome[]> {
  const architect = SOLVERS[solver];
  if (!architect) throw new Error(`«${solver}» non c'è: ${Object.keys(SOLVERS).join(', ')}`);
  const outcomes: Outcome[] = [];
  for (let seed = 1; seed <= seeds; seed++) for (const task of tasks) outcomes.push(await solve(task, architect, { seed }));
  return outcomes;
}

async function main(): Promise<void> {
  const { positionals: [command, where], values } = parseArgs({ allowPositionals: true, options: { solver: { type: 'string', default: 'regole' }, seeds: { type: 'string', default: '1' }, seed: { type: 'string' }, out: { type: 'string' }, because: { type: 'string' } } });
  const open = where === 'train' || where === 'validation';
  if (command === 'run' && open) {
    const outcomes = await work(readSuite(suiteFile(where)), values.solver, Number(values.seeds));
    console.log(JSON.stringify(total(outcomes), null, 1));
    if (values.out) writeFileSync(values.out, `${JSON.stringify({ suite: where, solver: values.solver, seeds: Number(values.seeds), total: total(outcomes), outcomes }, null, 1)}\n`);
  } else if (command === 'check' && open) {
    for (const task of readSuite(suiteFile(where))) {
      const problem = taskProblem(task) ?? ((await solve(task, idle, { attempts: 1 })).accepted ? 'chi sta fermo passa' : null);
      console.log(`${task.task_id}  ${task.kind}: ${problem ?? 'va bene'}`);
      if (problem) process.exitCode = 1;
    }
  } else if (command === 'new' && open && values.seed) {
    writeFileSync(suiteFile(where), build(where, Number(values.seed), console.log));
  } else if (command === 'holdout' && where) {
    const folder = outside(where);
    const file = join(folder, 'holdout.json');
    if (existsSync(file)) throw new Error(`${file} c'è già: rifarlo renderebbe inutili i confronti di prima`);
    mkdirSync(folder, { recursive: true });
    // Il seme non si stampa e non si salva. I motivi degli scarti direbbero qualcosa dei livelli: nemmeno quelli.
    const text = build('holdout', randomInt(1_000_000, 2 ** 31), () => process.stdout.write('.'));
    writeFileSync(file, text);
    writeFileSync(join(here, 'holdout.json'), `${JSON.stringify({ about: 'L’impronta dell’esame finale. I compiti stanno fuori dal repository.', tasks: 10, sha256: fingerprint(text), made_on: new Date().toISOString().slice(0, 10) }, null, 2)}\n`);
    console.log(`\nEsame pronto in ${folder}. Nel repository va solo l'impronta.`);
  } else if (command === 'exam' && where && values.because) {
    const text = readFileSync(join(outside(where), 'holdout.json'), 'utf8');
    const { sha256 } = JSON.parse(readFileSync(join(here, 'holdout.json'), 'utf8')) as { sha256: string };
    if (fingerprint(text) !== sha256) throw new Error('l’esame non è quello di cui il repository conosce l’impronta');
    const { by_kind: _, ...result } = total(await work(JSON.parse(text) as Task[], values.solver, Number(values.seeds)));
    appendFileSync(join(where, 'usi.jsonl'), `${JSON.stringify({ at: new Date().toISOString(), solver: values.solver, because: values.because, ...result })}\n`);
    console.log(JSON.stringify(result, null, 1));
  } else {
    console.error('npm run tasks -- run|check <train|validation> | new <train|validation> --seed N | holdout <cartella> | exam <cartella> --because "…"');
    process.exitCode = 2;
  }
}
if (process.argv[1]?.endsWith('cli.ts')) await main().catch((reason: Error) => { console.error(reason.message); process.exitCode = 1; });
