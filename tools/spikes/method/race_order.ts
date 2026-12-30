/**
 * Quanto sbaglia una gara se le partenze contano nell'ordine in cui finiscono, invece che nell'ordine dei semi?
 * Le due strade sono uguali: ogni verdetto è un errore. La durata di una partenza è legata al suo risultato con forza `r`.
 * Uso: `node tools/spikes/method/race_order.ts`.
 */
import { PATIENCE, raceState } from '../../../method/race_state.ts';

const RACES = 20_000;
let dice = 20261230;
const random = (): number => { dice = (dice + 0x6d2b79f5) >>> 0; let t = Math.imul(dice ^ (dice >>> 15), 1 | dice); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32; };
const normal = () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
/** Ordine di arrivo con `jobs` partenze insieme: appena una finisce, comincia la successiva. */
function arrivals(durations: number[], jobs: number): number[] {
  const free = Array.from({ length: jobs }, () => 0);
  return durations.map((duration, index) => { const slot = free.indexOf(Math.min(...free)); free[slot]! += duration; return { index, end: free[slot]! }; }).sort((a, b) => a.end - b.end).map(({ index }) => index);
}
for (const r of [0, 0.3, 0.6]) for (const jobs of [1, 2, PATIENCE]) {
  let [wrong, wins] = [0, 0];
  for (let race = 0; race < RACES; race++) {
    const differences = Array.from({ length: PATIENCE }, normal);
    const durations = differences.map((difference) => Math.exp(0.6 * (-r * difference + Math.sqrt(1 - r * r) * normal())));
    const { state } = raceState(arrivals(durations, jobs).map((index) => ({ race: 'x', seed: index, current: 0, challenger: differences[index]! })));
    if (state === 'vince la sfidante') wins++;
    if (state === 'vince la sfidante' || state === 'resta com’è') wrong++;
  }
  console.log(`legame ${r.toFixed(1)}, ${String(jobs).padStart(2)} insieme: verdetti sbagliati ${(100 * wrong / RACES).toFixed(1)}%, a favore della sfidante ${(100 * wins / RACES).toFixed(1)}%`);
}
