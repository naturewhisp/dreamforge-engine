/**
 * Fa correre la regola attuale e una sfidante dalle stesse partenze, e si ferma appena il verdetto è chiaro.
 * Uso: `npm run race -- [--starts 4] [--jobs 2] [--game examples/tetti-al-tramonto] [--iterations 200]`.
 * Ogni partenza finita è una riga di `benchmarks/method/races.jsonl`: si può interrompere con Ctrl+C e rilanciare quando
 * si vuole, riprende dalla partenza dopo. Le partenze a metà si buttano e si rifanno.
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { evaluateLevel, type GameConcept } from '@dreamforge/engine-web';
import { compile } from '../agent-runtime/src/blueprint.ts';
import { designLevel } from '../agent-runtime/src/design_level.ts';
import { Lease } from '../agent-runtime/src/kernel/lease.ts';
import { seedProblem } from '../agent-runtime/src/reserved.ts';
import { raceState, type Start } from './race_state.ts';

export interface Challenger { id: string; name: string; options: { tolerance?: number } }
const LOG = fileURLToPath(new URL('../benchmarks/method/races.jsonl', import.meta.url));
export const challengers = (): Challenger[] => JSON.parse(readFileSync(new URL('races.json', import.meta.url), 'utf8'));
export const startsOf = (race: string, log = LOG): Start[] =>
  !existsSync(log) ? [] : readFileSync(log, 'utf8').split('\n').filter((line) => line.trim() !== '').map((line) => JSON.parse(line) as Start).filter((start) => start.race === race);
/** La prima partenza mai usata, saltando quelle riservate alle prove con persone. */
export function nextSeed(used: Set<number>): number {
  let seed = 11;
  while (used.has(seed) || seedProblem(seed)) seed++;
  return seed;
}
/** Voto vero: prove mai viste dal ciclo. */
const TRUTH = { seed: 7777, trials: 200 };

function runStart(game: string, { id, options }: Challenger, seed: number, iterations: number): Start {
  const concept: GameConcept = JSON.parse(readFileSync(join(game, 'concept.json'), 'utf8'));
  const run = (extra: Challenger['options']): number => {
    const { champion } = designLevel(concept, { seed, iterations, patience: iterations, trials: 16, ...extra });
    return evaluateLevel(compile(champion, concept, 'level_race'), concept, TRUTH).total;
  };
  return { race: id, seed, current: run({}), challenger: run(options) };
}

async function main(): Promise<void> {
  const { values } = parseArgs({ options: {
    starts: { type: 'string', default: '4' }, jobs: { type: 'string', default: '2' }, iterations: { type: 'string', default: '200' },
    game: { type: 'string', default: 'examples/tetti-al-tramonto' }, log: { type: 'string', default: LOG }, one: { type: 'string' }, race: { type: 'string' },
  } });
  const [game, log, iterations] = [resolve(values.game), resolve(values.log), Number(values.iterations)];
  const race = challengers().find(({ id }) => !values.race || id === values.race);
  if (!race) throw new Error(`gara sconosciuta: ${values.race ?? 'nessuna in method/races.json'}`);
  if (values.one) { console.log(JSON.stringify(runStart(game, race, Number(values.one), iterations))); return; }

  const lease = Lease.take(dirname(log));
  if (!lease) { console.error('una gara è già in corso su questo registro'); process.exitCode = 2; return; }
  const used = new Set(startsOf(race.id, log).map(({ seed }) => seed));
  const running = new Set<ChildProcess>();
  let stopping = false;
  const stop = () => { stopping = true; for (const child of running) child.kill(); };
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK'] as const) process.once(signal, stop);
  let left = Number(values.starts);
  const tell = () => { const { state, starts, gain } = raceState(startsOf(race.id, log)); console.log(`${race.name}: ${state} dopo ${starts} partenze, differenza media ${gain >= 0 ? '+' : ''}${(gain * 100).toFixed(1)} punti`); return state; };
  const worker = async () => {
    while (!stopping && left-- > 0 && raceState(startsOf(race.id, log)).state === 'in corso') {
      const seed = nextSeed(used);
      used.add(seed);
      const child = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', fileURLToPath(import.meta.url), '--one', String(seed), '--race', race.id, '--game', game, '--iterations', String(iterations)], { stdio: ['ignore', 'pipe', 'inherit'] });
      running.add(child);
      let output = '';
      child.stdout!.on('data', (text) => { output += text; });
      const code = await new Promise((done) => child.on('close', done));
      running.delete(child);
      if (code !== 0) { if (!stopping) throw new Error(`la partenza ${seed} non è finita`); return; }
      appendFileSync(log, output);
      tell();
    }
  };
  tell();
  await Promise.all(Array.from({ length: Number(values.jobs) }, worker));
  lease.release();
  if (stopping) { console.log('In pausa: le partenze finite sono salvate, quelle a metà si rifaranno.'); process.exitCode = 3; }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
