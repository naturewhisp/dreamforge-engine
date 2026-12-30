/**
 * Fa gareggiare il modo di lavorare attuale e una sfidante dalle stesse partenze, e si ferma appena il verdetto è chiaro.
 * Uso: `npm run race -- [<progetto>] [--race nome] [--starts 4] [--jobs 2]`. Senza progetto cerca in `method.projects.json`.
 *
 * Il progetto dice con quale comando si fa una partenza (`run` in `method.json`). Al comando si aggiungono `--seed N` e
 * `--options {…}`; il risultato è il numero scritto nell'ultima riga. Può essere un programma qualunque, in qualunque
 * lingua. Se esce con 4 quella partenza è riservata, e si passa alla successiva.
 *
 * Ogni partenza finita è una riga di `races.jsonl` nella cartella del progetto: si può interrompere con Ctrl+C e
 * rilanciare quando si vuole. Le partenze a metà si buttano e si rifanno.
 *
 * La stessa gara si può dividere su tante macchine (`.github/workflows/gara.yml`, ADR-037):
 *   --plan [--starts 15]        dice quali partenze servono; con --again quelle già note, per controllare una macchina
 *   --only N --into <cartella>  fa una partenza e ne scrive il risultato in un file, senza toccare il registro
 *   --collect <cartella o file> mette i risultati nel registro. Se una partenza già nota è cambiata, si ferma
 * I due modi di lavorare di una partenza girano sempre sulla stessa macchina: una macchina diversa non sposta il confronto.
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { Lease } from './lease.ts';
import { openProject, type Race } from './project.ts';
import { PATIENCE, raceState, type Outcome, type RaceState } from './race_state.ts';

const RESERVED = 4;
const FIRST_SEED = 1;

export const outcomesOf = (folder: string, race: string): Outcome[] => {
  const file = join(folder, 'races.jsonl');
  return !existsSync(file) ? [] : readFileSync(file, 'utf8').split('\n').filter((line) => line.trim() !== '').map((line) => JSON.parse(line) as Outcome).filter((outcome) => outcome.race === race);
};
/** Com'è messa una gara, secondo il registro del progetto. */
export const stateOf = (folder: string, race: Race): RaceState => raceState(outcomesOf(folder, race.id), race.better, race.first_seed ?? FIRST_SEED);
const record = (folder: string, outcome: Outcome) => appendFileSync(join(folder, 'races.jsonl'), `${JSON.stringify(outcome)}\n`);

/** I primi semi senza risultato. */
function missingSeeds(folder: string, race: Race, count: number): number[] {
  const known = new Set(outcomesOf(folder, race.id).map(({ seed }) => seed));
  const seeds: number[] = [];
  for (let seed = race.first_seed ?? FIRST_SEED; seeds.length < count; seed++) if (!known.has(seed)) seeds.push(seed);
  return seeds;
}

/** Il modo attuale contro la sfidante, in parole. */
const said = (outcome: Outcome) => ('reserved' in outcome ? 'riservata' : `${outcome.current} contro ${outcome.challenger}`);
const bySeed = (outcomes: Outcome[]) => outcomes.toSorted((a, b) => a.seed - b.seed);

/** Legge i risultati arrivati da altre macchine: una cartella di file, o un file con una partenza per riga. Tutto o niente: un file estraneo o una partenza cambiata fermano tutto. */
function collect(folder: string, race: Race, from: string): { arrived: Outcome[]; fresh: Outcome[]; same: number; problems: string[] } {
  const known = new Map(outcomesOf(folder, race.id).map((outcome) => [outcome.seed, outcome]));
  const [arrived, fresh, problems]: [Outcome[], Outcome[], string[]] = [[], [], []];
  let same = 0;
  const files = statSync(from).isDirectory() ? readdirSync(from).filter((name) => name.endsWith('.json')).map((name) => join(from, name)) : [from];
  for (const [file, line] of files.flatMap((path) => readFileSync(path, 'utf8').split('\n').filter((text) => text.trim() !== '').map((text) => [basename(path), text] as const))) {
    const outcome = JSON.parse(line) as Outcome;
    const valid = outcome.race === race.id && Number.isSafeInteger(outcome.seed) && ('reserved' in outcome ? outcome.reserved === true : Number.isFinite(outcome.current) && Number.isFinite(outcome.challenger));
    if (!valid) { problems.push(`${file} non è il risultato di una partenza di «${race.id}»`); continue; }
    arrived.push(outcome);
    const before = known.get(outcome.seed);
    if (!before) fresh.push(outcome);
    else if (said(before) === said(outcome)) same++;
    else problems.push(`partenza ${outcome.seed}: era ${said(before)}, ora ${said(outcome)}. O è cambiato il progetto, o questa macchina fa conti diversi`);
  }
  return { arrived: bySeed(arrived), fresh: bySeed(fresh), same, problems };
}

async function main(): Promise<void> {
  const { values, positionals: [named] } = parseArgs({ allowPositionals: true, options: {
    race: { type: 'string' }, starts: { type: 'string', default: '4' }, jobs: { type: 'string', default: '2' },
    plan: { type: 'boolean' }, again: { type: 'boolean' }, only: { type: 'string' }, into: { type: 'string', default: '.' }, collect: { type: 'string' },
  } });
  const fail = (message: string): never => { console.error(message); process.exit(2); };
  const folders: string[] = named ? [named] : existsSync('method.projects.json') ? JSON.parse(readFileSync('method.projects.json', 'utf8')) : fail('indica la cartella del progetto');
  const [folder, race] = folders.flatMap((one) => openProject(one).races.map((entry): [string, Race] => [one, entry])).find(([, { id, closed }]) => (values.race ? id === values.race : !closed))
    ?? fail(values.race ? `gara sconosciuta: ${values.race}` : 'nessuna gara aperta in method.json');

  if (values.plan) {
    const state = stateOf(folder, race);
    const seeds = values.again ? outcomesOf(folder, race.id).flatMap((outcome) => ('reserved' in outcome ? [] : [outcome.seed])).sort((a, b) => a - b)
      : state.state === 'in corso' ? missingSeeds(folder, race, Math.min(Number(values.starts), PATIENCE - state.starts)) : [];
    console.log(JSON.stringify({ project: folder, race: race.id, seeds }));
    return;
  }
  const running = new Set<ChildProcess>();
  let stopping = false;
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK'] as const) process.once(signal, () => { stopping = true; for (const child of running) child.kill(); });

  /** Il numero di un modo di lavorare, `null` se la gara è stata interrotta. */
  const measure = async (seed: number, options: object): Promise<number | 'riservata' | null> => {
    const [program = '', ...rest] = race.run;
    const [command, before] = program === 'node' ? [process.execPath, ['--disable-warning=ExperimentalWarning']] : [program, []];
    const child = spawn(command, [...before, ...rest, '--seed', String(seed), '--options', JSON.stringify(options)], { stdio: ['ignore', 'pipe', 'inherit'] });
    running.add(child);
    let output = '';
    child.stdout!.on('data', (text) => { output += text; });
    const code = await new Promise<number | null>((done, wrong) => { child.on('close', done); child.on('error', wrong); });
    running.delete(child);
    if (stopping) return null;
    if (code === RESERVED) return 'riservata';
    const value = Number(output.trim().split('\n').at(-1));
    if (code !== 0 || output.trim() === '' || !Number.isFinite(value)) throw new Error(`la partenza ${seed} non ha dato un numero (uscita ${code}): ${output.trim().slice(-200) || 'niente'}`);
    return value;
  };
  const outcome = (seed: number, current: number | 'riservata' | null, challenger: number | 'riservata' | null): Outcome | null =>
    current === null || challenger === null ? null : current === 'riservata' || challenger === 'riservata' ? { race: race.id, seed, reserved: true } : { race: race.id, seed, current, challenger };

  if (values.only !== undefined) {
    const seed = Number(values.only);
    const result = outcome(seed, ...await Promise.all([measure(seed, race.current), measure(seed, race.challenger)]));
    if (!result) { process.exitCode = 3; return; }
    mkdirSync(values.into, { recursive: true });
    writeFileSync(join(values.into, `${race.id}-${seed}.json`), `${JSON.stringify(result)}\n`);
    console.log(JSON.stringify(result));
    return;
  }

  const lease = Lease.take(folder) ?? fail('una gara è già in corso su questo progetto');
  const tell = () => {
    const { state, starts, gain, missing } = stateOf(folder, race);
    console.log(`${race.name}: ${state} dopo ${starts} partenze, differenza media ${gain >= 0 ? '+' : ''}${Number(gain.toPrecision(2))}`);
    if (missing !== undefined) console.log(`Le partenze successive aspettano: manca la ${missing}.`);
  };
  if (values.collect !== undefined) {
    const { arrived, fresh, same, problems } = collect(folder, race, values.collect);
    for (const one of arrived) console.log(`partenza ${one.seed}: ${said(one)}`);
    if (problems.length > 0) { console.error(problems.join('\n')); process.exitCode = 1; }
    else {
      for (const one of fresh) record(folder, one);
      if (same > 0) console.log(`${same} partenze già note, tutte uguali.`);
      tell();
    }
    lease.release();
    return;
  }

  const taken = new Set<number>();
  let left = Number(values.starts);
  const worker = async () => {
    while (!stopping && left > 0 && stateOf(folder, race).state === 'in corso') {
      left--;
      const seed = missingSeeds(folder, race, taken.size + 1).find((free) => !taken.has(free))!;
      taken.add(seed);
      const current = await measure(seed, race.current);
      const result = outcome(seed, current, typeof current === 'number' ? await measure(seed, race.challenger) : current);
      if (!result) continue;
      record(folder, result);
      if ('reserved' in result) left++;
      else tell();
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
