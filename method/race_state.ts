/**
 * Gara tra il modo di lavorare attuale e uno sfidante (ADR-033): partono dalle stesse condizioni, e la differenza si
 * scommette. Una manopola si può sempre rimettere com'era, quindi basta un'asticella più bassa di quella di chi giudica:
 * nelle simulazioni (`tools/spikes/method/self_check.ts`) 5 volte la posta e 15 partenze rendono quasi quanto cambiare
 * subito, sbagliando un terzo o due terzi in meno.
 */
import { Comparison } from './evidence.ts';

export interface Start { race: string; seed: number; current: number; challenger: number }
export const STAKE = 5;
export const PATIENCE = 15;

export type RaceVerdict = 'in corso' | 'vince la sfidante' | 'resta com’è' | 'troppo simili';
export interface RaceState { state: RaceVerdict; starts: number; capital: number; rival: number; /** Differenza media, positiva se è meglio la sfidante. */ gain: number }

export function raceState(starts: Start[], better: 'più alto' | 'più basso' = 'più alto'): RaceState {
  const comparison = new Comparison();
  let [capital, rival, count, sum] = [1, 1, 0, 0];
  let state: RaceVerdict = 'in corso';
  for (const { current, challenger } of starts) {
    if (state !== 'in corso') break;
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
  return { state, starts: count, capital, rival, gain: count === 0 ? 0 : sum / count };
}
