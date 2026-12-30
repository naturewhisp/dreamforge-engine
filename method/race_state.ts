/**
 * Gara continua tra la regola attuale e una sfidante (ADR-033): ogni partenza le fa correre entrambe, e la differenza si
 * scommette. Una manopola si può sempre rimettere com'era, quindi basta un'asticella più bassa di quella di chi giudica:
 * nelle simulazioni (`tools/spikes/method/self_check.ts`) 5 volte la posta e 15 partenze rendono quasi quanto cambiare
 * subito, sbagliando un terzo o due terzi in meno.
 */
import { pairedBet } from './evidence.ts';

export interface Start { race: string; seed: number; current: number; challenger: number }
export const STAKE = 5;
export const PATIENCE = 15;

export type RaceVerdict = 'in corso' | 'vince la sfidante' | 'resta com’è' | 'troppo simili';
export interface RaceState { state: RaceVerdict; starts: number; capital: number; rival: number; gain: number }

export function raceState(starts: Start[]): RaceState {
  let [capital, rival, count] = [1, 1, 0];
  let sum = 0;
  let state: RaceVerdict = 'in corso';
  for (const { current, challenger } of starts) {
    if (state !== 'in corso') break;
    const difference = challenger - current;
    capital *= pairedBet(difference);
    rival *= pairedBet(-difference);
    sum += difference;
    count++;
    if (capital >= STAKE) state = 'vince la sfidante';
    else if (rival >= STAKE) state = 'resta com’è';
    else if (count >= PATIENCE) state = 'troppo simili';
  }
  return { state, starts: count, capital, rival, gain: count === 0 ? 0 : sum / count };
}
