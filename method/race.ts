/**
 * Fa gareggiare il modo di lavorare attuale e una sfidante dalle stesse partenze, e si ferma appena il verdetto è chiaro.
 * Uso: `npm run race -- <progetto> [--race nome] [--starts 4] [--jobs 2]`.
 *
 * Il progetto dice con quale comando si fa una partenza (`run` in `method.json`). Al comando si aggiungono `--seed N` e
 * `--options {…}`; il risultato è il numero scritto nell'ultima riga. Può essere un programma qualunque, in qualunque
 * lingua. Se esce con 4 quella partenza è riservata, e si passa alla successiva.
 *
 * Ogni partenza finita è una riga di `races.jsonl` nella cartella del progetto: si può interrompere con Ctrl+C e
 * rilanciare quando si vuole. Le partenze a metà si buttano e si rifanno.
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { Lease } from './lease.ts';
import { openProject, type Race } from './project.ts';
import { raceState, type Start } from './race_state.ts';

const RESERVED = 4;
const FIRST_SEED = 1;

export const startsOf = (folder: string, race: string): Start[] => {
  const file = join(folder, 'races.jsonl');
  return !existsSync(file) ? [] : readFileSync(file, 'utf8').split('\n').filter((line) => line.trim() !== '').map((line) => JSON.parse(line) as Start).filter((start) => start.race === race);
};

async function main(): Promise<void> {
  const { values, positionals: [folder] } = parseArgs({ allowPositionals: true, options: { race: { type: 'string' }, starts: { type: 'string', default: '4' }, jobs: { type: 'string', default: '2' } } });
  const fail = (message: string): never => { console.error(message); process.exit(2); };
  if (!folder) return fail('indica la cartella del progetto');
  const { races } = openProject(folder);
  const race: Race = races.find(({ id, closed }) => (values.race ? id === values.race : !closed)) ?? fail(values.race ? `gara sconosciuta: ${values.race}` : 'nessuna gara aperta in method.json');
  const lease = Lease.take(folder) ?? fail('una gara è già in corso su questo progetto');

  const used = new Set(startsOf(folder, race.id).map(({ seed }) => seed));
  const next = (): number => {
    let seed = race.first_seed ?? FIRST_SEED;
    while (used.has(seed)) seed++;
    used.add(seed);
    return seed;
  };
  const running = new Set<ChildProcess>();
  let stopping = false;
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK'] as const) process.once(signal, () => { stopping = true; for (const child of running) child.kill(); });

  /** Il risultato di una partenza, `null` se è riservata o interrotta. */
  const measure = async (seed: number, options: object): Promise<number | null> => {
    const [program = '', ...rest] = race.run;
    const [command, before] = program === 'node' ? [process.execPath, ['--disable-warning=ExperimentalWarning']] : [program, []];
    const child = spawn(command, [...before, ...rest, '--seed', String(seed), '--options', JSON.stringify(options)], { stdio: ['ignore', 'pipe', 'inherit'] });
    running.add(child);
    let output = '';
    child.stdout!.on('data', (text) => { output += text; });
    const code = await new Promise<number | null>((done, wrong) => { child.on('close', done); child.on('error', wrong); });
    running.delete(child);
    if (stopping || code === RESERVED) return null;
    const value = Number(output.trim().split('\n').at(-1));
    if (code !== 0 || output.trim() === '' || !Number.isFinite(value)) throw new Error(`la partenza ${seed} non ha dato un numero (uscita ${code}): ${output.trim().slice(-200) || 'niente'}`);
    return value;
  };
  const tell = () => { const { state, starts, gain } = raceState(startsOf(folder, race.id), race.better); console.log(`${race.name}: ${state} dopo ${starts} partenze, differenza media ${gain >= 0 ? '+' : ''}${Number(gain.toPrecision(2))}`); };
  let left = Number(values.starts);
  const worker = async () => {
    while (!stopping && left > 0 && raceState(startsOf(folder, race.id), race.better).state === 'in corso') {
      left--;
      const seed = next();
      const current = await measure(seed, race.current);
      const challenger = current === null ? null : await measure(seed, race.challenger);
      if (current === null || challenger === null) { if (!stopping) left++; continue; }
      appendFileSync(join(folder, 'races.jsonl'), `${JSON.stringify({ race: race.id, seed, current, challenger } satisfies Start)}\n`);
      tell();
    }
  };
  tell();
  try {
    await Promise.all(Array.from({ length: Number(values.jobs) }, worker));
  } finally {
    for (const child of running) child.kill();
    lease.release();
  }
  if (stopping) { console.log('In pausa: le partenze finite sono salvate, quelle a metà si rifaranno.'); process.exitCode = 3; }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
