/**
 * Chi gioca, in numeri. Valori di partenza: i ritardi vengono dalla ricerca di Cymatica, il resto va tarato su partite vere
 * di ogni progetto, e sta nel suo `player.json`.
 */
import type { Limits } from './player.ts';

export interface Profile {
  limits: Limits;
  /** Quanto ci si fa ingannare dall'altezza in volo: vedi `jumper.ts`. */
  lift: number;
}
export const PROFILES = {
  /** Vede tutto subito e non sbaglia: dice se un livello si può fare, non se è difficile. */
  perfetto: { limits: { delay: 0, notice: 0, eye: 0, hand: 0, horizon: 80, think: 4, caution: 0.5 }, lift: 0 },
  esperto: { limits: { delay: 12, notice: 21, eye: 5, hand: 1, horizon: 80, think: 10, caution: 2 }, lift: 0.05 },
  medio: { limits: { delay: 16, notice: 45, eye: 9, hand: 1, horizon: 80, think: 14, caution: 4 }, lift: 0.15 },
  principiante: { limits: { delay: 20, notice: 60, eye: 14, hand: 3, horizon: 70, think: 18, caution: 4 }, lift: 0.3 },
} satisfies Record<string, Profile>;
export type ProfileName = keyof typeof PROFILES;
