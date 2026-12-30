/**
 * La mira di un salto: di quanti gradi la direzione di partenza manca il centro del tetto a cui si
 * punta. Serve a tarare il giocatore simulato su chi gioca davvero (ADR-029).
 */
import type { Entity, Vec3 } from '../types.ts';

export interface Aim { to: string; degrees: number }

/** Oltre questa distanza un tetto non è a portata di salto. */
const REACH = 13;
/** Oltre questo angolo non si stava puntando a quel tetto. */
const WIDEST = 60;
const SLOW = 1;

export function aimOf(entities: Entity[], from: string, [px, , pz]: Vec3, [vx, , vz]: Vec3): Aim | null {
  if (Math.hypot(vx, vz) < SLOW) return null;
  const heading = Math.atan2(vz, vx);
  let best: Aim | null = null;
  for (const { id, semantic_class, transform: { position: [x, , z] } } of entities) {
    if (semantic_class !== 'platform' || id === from || Math.hypot(x - px, z - pz) > REACH) continue;
    const turn = heading - Math.atan2(z - pz, x - px);
    const degrees = Math.round((Math.atan2(Math.sin(turn), Math.cos(turn)) * 180) / Math.PI) + 0;
    if (Math.abs(degrees) <= WIDEST && (!best || Math.abs(degrees) < Math.abs(best.degrees))) best = { to: id, degrees };
  }
  return best;
}
