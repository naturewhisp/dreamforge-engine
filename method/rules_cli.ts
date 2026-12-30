/**
 * Le regole di un progetto rispettano lo standard? E che cosa resta da provare?
 * Uso: `npm run rules -- <progetto>`, oppure `npm run rules -- --new <cartella> <nome>` per cominciarne uno.
 * Esce con 1 se c'è qualcosa da sistemare.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { openProject, type Project } from './project.ts';
import { checkStandard, QUESTIONS, type Example } from './standard.ts';
import type { Measures, RuleSet } from './rules.ts';

const [first, ...rest] = process.argv.slice(2);
const fail = (message: string): never => { console.error(message); process.exit(2); };

/** Chiede al mestiere di misurare un esempio, una volta sola per nome. */
export function measured({ folder, measure }: Project): Example {
  const known = new Map<string, Measures | null>();
  return (name) => {
    if (!measure) return null;
    if (!known.has(name)) {
      const [program = '', ...args] = measure;
      const [command, before] = program === 'node' ? [process.execPath, ['--disable-warning=ExperimentalWarning']] : [program, []];
      const { status, stdout } = spawnSync(command, [...before, ...args, folder, name], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
      known.set(name, status === 0 ? (JSON.parse(stdout) as Measures) : null);
    }
    return known.get(name)!;
  };
}

function create(folder: string, name: string): void {
  if (existsSync(join(folder, 'method.json')) || existsSync(join(folder, 'rules.json'))) fail(`${folder} contiene già un progetto`);
  mkdirSync(folder, { recursive: true });
  const write = (file: string, content: object) => writeFileSync(join(folder, file), `${JSON.stringify(content, null, 2)}\n`);
  write('method.json', { project: name, knobs: [], instruments: [], races: [] });
  write('rules.json', { name, charter: Object.fromEntries(Object.keys(QUESTIONS).map((question) => [question, ''])), rules: [], retired: [] });
  console.log(`Creato ${folder}. Si comincia dalle sette domande di \`charter\`, in rules.json:\n${Object.entries(QUESTIONS).map(([id, question]) => `- ${id}: ${question}`).join('\n')}`);
}

function check(folder: string): void {
  const project = openProject(folder);
  const file = join(folder, 'rules.json');
  if (!existsSync(file)) fail(`${folder} non ha ancora un rules.json`);
  const { rules, retired = [] } = JSON.parse(readFileSync(file, 'utf8')) as RuleSet;
  const problems = checkStandard(file, { knobs: project.knobs, example: measured(project) });
  const count = (state: string) => rules.filter((rule) => rule.state === state).length;
  console.log(`${project.project}: ${rules.length} regole, ${count('confermata')} confermate, ${count('ipotesi')} ipotesi, ${retired.length} ritirate`);
  if (problems.length === 0) console.log('In regola con lo standard.');
  else {
    console.log('\nDa sistemare:');
    for (const { id, message } of problems) console.log(`- ${id}: ${message}`);
    process.exitCode = 1;
  }
  const waiting = rules.filter(({ state }) => state === 'ipotesi');
  if (waiting.length > 0) console.log(`\nIpotesi da provare, e che cosa le smentirebbe:\n${waiting.map(({ id, refuted_if }) => `- ${id}: ${refuted_if}`).join('\n')}`);
}

if (first === '--new') create(rest[0] ?? fail('indica la cartella'), rest[1] ?? fail('indica il nome del progetto'));
else check(first ?? fail('indica la cartella di un progetto'));
