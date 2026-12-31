/**
 * Fa giocare molte volte il giocatore con limiti umani e riassume com'è andata.
 * Uso: `npm run autoplay -- <cartella del gioco> [--version "Con te"] [--profile medio] [--plays 40] [--tilt 27] [--from 1]`.
 *
 * Il profilo `gioco` usa `player.json`, tarato sulle partite vere di quel gioco.
 */
import { existsSync, readFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { play, PROFILES, type Level, type Played, type Profile, type ProfileName } from '@dreamforge/engine-web';
import { crossings, type Crossing } from '../adapters/levels/margin.ts';
import { openGame } from './game.ts';

export interface Session { level: Level; profile: Profile; seed: number; tilt?: number }
export type Alone = Omit<Played, 'inputs'> & { crossings: Crossing[] };

const alone = ({ level, profile: { limits, lift }, seed, tilt }: Session): Alone => {
  const { inputs, ...played } = play(level, { limits, lift, seed, ...(tilt === undefined ? {} : { tilt }) });
  return { ...played, crossings: crossings(level, { inputs }) };
};
if (!isMainThread && (workerData as { alone?: Session[] } | null)?.alone) for (const [index, session] of (workerData as { alone: [number, Session][] }).alone) parentPort!.postMessage([index, alone(session)]);

/** Le partite non si parlano: si dividono tra i processori, e l'ordine non cambia il risultato. */
export async function playMany(sessions: Session[], jobs = availableParallelism()): Promise<Alone[]> {
  const played: Alone[] = [];
  await Promise.all(Array.from({ length: Math.min(jobs, sessions.length) }, (_, turn) => new Promise<void>((done, fail) => {
    const worker = new Worker(fileURLToPath(import.meta.url), { workerData: { alone: sessions.map((session, index) => [index, session]).filter((_, index) => index % jobs === turn) } });
    worker.on('message', ([index, one]: [number, Alone]) => { played[index] = one; });
    worker.on('error', fail);
    worker.on('exit', () => done());
  })));
  return played;
}

/** I limiti tarati sulle partite di questo gioco, se ci sono. */
export function profileOf(folder: string, name: string): Profile {
  const own = join(folder, 'player.json');
  if (name === 'gioco') {
    if (!existsSync(own)) throw new Error(`${folder} non ha ancora un player.json: servono partite vere`);
    const { limits, lift } = JSON.parse(readFileSync(own, 'utf8')) as Profile;
    return { limits, lift };
  }
  const profile = PROFILES[name as ProfileName];
  if (!profile) throw new Error(`profilo sconosciuto «${name}»: ci sono gioco, ${Object.keys(PROFILES).join(', ')}`);
  return profile;
}

const mean = (values: number[]) => (values.length === 0 ? 0 : values.reduce((sum, value) => sum + value, 0) / values.length);
export function summary(plays: Alone[]) {
  const margins = plays.flatMap((one) => one.crossings.map(({ margin }) => margin));
  const where: Record<string, number> = {};
  for (const { falls } of plays) for (const fall of falls) where[fall] = (where[fall] ?? 0) + 1;
  return {
    plays: plays.length, completed: plays.filter(({ completed }) => completed).length, seconds: mean(plays.map(({ seconds }) => seconds)), idle: mean(plays.map(({ idle }) => idle)), looks: mean(plays.map(({ looks }) => looks)),
    falls: mean(plays.map(({ falls }) => falls.length)), margin: mean(margins), hits: mean(margins.map((margin) => (margin <= 0 ? 1 : 0))), where,
  };
}

if (isMainThread && process.argv[1]?.endsWith('play_alone.ts')) {
  const { positionals: [folder], values } = parseArgs({ allowPositionals: true, options: { version: { type: 'string' }, profile: { type: 'string', default: 'medio' }, plays: { type: 'string', default: '40' }, from: { type: 'string', default: '1' }, tilt: { type: 'string' } } });
  if (!folder) { console.error('indica la cartella del gioco'); process.exit(2); }
  const { versions } = openGame(folder);
  const profile = profileOf(folder, values.profile);
  const number = (value: number, digits = 0) => value.toLocaleString('it', { maximumFractionDigits: digits });
  for (const { label, level } of versions.filter(({ label }) => !values.version || label === values.version)) {
    const sessions = Array.from({ length: Number(values.plays) }, (_, index): Session => ({ level, profile, seed: Number(values.from) + index, ...(values.tilt ? { tilt: (Number(values.tilt) * Math.PI) / 180 } : {}) }));
    const result = summary(await playMany(sessions));
    console.log(`${label}: finito ${result.completed} volte su ${result.plays}, ${number(result.seconds)} s, ${number(result.falls, 1)} cadute a partita, fermo il ${number(result.idle * 100)}% del tempo${result.margin > 0 ? `, ${number(result.margin, 2)} m oltre gli spuntoni, presi ${number(result.hits * 100)} volte su 100` : ''}`);
    const places = Object.entries(result.where).sort(([, a], [, b]) => b - a).slice(0, 6).map(([place, times]) => `${place} (${times})`);
    if (places.length > 0) console.log(`  cade soprattutto da: ${places.join(', ')}`);
  }
}
