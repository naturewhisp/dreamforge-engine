/**
 * Gara tra il modo di lavorare attuale e uno sfidante (ADR-033): partono dalle stesse condizioni, e la differenza si
 * scommette. Una manopola si può sempre rimettere com'era, quindi basta un'asticella più bassa di quella di chi giudica:
 * nelle simulazioni (`tools/spikes/method/self_check.ts`) 5 volte la posta e 15 partenze rendono quasi quanto cambiare
 * subito, sbagliando un terzo o due terzi in meno.
 *
 * Le partenze contano nell'ordine dei semi, non in quello in cui finiscono, e il conto si ferma al primo buco. Se chi fa
 * meglio finisse anche prima, contarle all'arrivo darebbe la vittoria a una sfidante identica fino a una volta su due
 * (`tools/spikes/method/race_order.ts`, quindici partenze insieme).
 */
import { Comparison } from './evidence.ts';

export interface Start { race: string; seed: number; current: number; challenger: number }
/** Il progetto non può usare questo seme: non è un risultato, ma nemmeno un buco. */
export interface Reserved { race: string; seed: number; reserved: true }
export type Outcome = Start | Reserved;
export const STAKE = 5;
export const PATIENCE = 15;

export type RaceVerdict = 'in corso' | 'vince la sfidante' | 'resta com’è' | 'troppo simili';
export interface RaceState { state: RaceVerdict; starts: number; capital: number; rival: number; /** Differenza media, positiva se è meglio la sfidante. */ gain: number; /** La partenza che manca, se ce ne sono altre dopo di lei che aspettano. */ missing?: number }

export function raceState(outcomes: Outcome[], better: 'più alto' | 'più basso' = 'più alto', first = Math.min(...outcomes.map(({ seed }) => seed))): RaceState {
  const comparison = new Comparison();
  let [capital, rival, count, sum] = [1, 1, 0, 0];
  let state: RaceVerdict = 'in corso';
  let missing: number | undefined;
  let expected = first;
  for (const outcome of outcomes.toSorted((a, b) => a.seed - b.seed)) {
    if (state !== 'in corso') break;
    if (outcome.seed !== expected) { missing = expected; break; }
    expected++;
    if ('reserved' in outcome) continue;
    const { current, challenger } = outcome;
    const difference = better === 'più alto' ? challenger - current : current - challenger;
    const { bet, against } = comparison.add(difference);
    capital *= bet;
    rival *= against;
    sum += difference;
    count++;
    if (capital >= STAKE) state = 'vince la sfidante';
    else if (rival >= STAKE) state = 'resta com’è';
    else if (count >= PATIENCE) state = 'troppo simili';
  }
  return { state, starts: count, capital, rival, gain: count === 0 ? 0 : sum / count, ...(missing === undefined ? {} : { missing }) };
}
