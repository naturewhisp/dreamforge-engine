/**
 * Il secondo parere (ADR-044). Quando il giocatore che prova le tecniche dice «non si può finire», ci prova quello che vede,
 * senza limiti. Se arriva in fondo senza cadere, ciò che ha premuto è la dimostrazione. Se non ci arriva, resta valido il primo
 * parere: nemmeno lui può provare che un livello sia impossibile.
 */
import { tour, type Tour } from '../game/playtest.ts';
import { TICK_RATE, type Input } from '../game/simulation.ts';
import type { Level } from '../game/types.ts';
import { play, type Played } from './jumper.ts';
import { PROFILES } from './profiles.ts';

/** Quanto lo si lascia provare. Un livello del prototipo si finisce in meno di quaranta secondi. */
const MOST_SECONDS = 120;

function attempt(level: Level): Played | null {
  try {
    const played = play(level, { ...PROFILES.perfetto, seed: 1, most_seconds: MOST_SECONDS, most_falls: 0 });
    return played.completed ? played : null;
  } catch {
    // Nemmeno a occhio si vede una strada.
    return null;
  }
}
const tapeOf = ({ inputs }: Played): Input[] => inputs.flatMap(([x, z, jump, ticks]) => Array<Input>(ticks).fill({ x, z, jump: jump === 1 }));

/** La strada più diretta, senza deviare per le monete. `null` se non la trova. */
export function showWay(level: Level): Input[] | null {
  const coins = new Set(level.rules.collectible_ids);
  const scene = { ...level.scene, entities: level.scene.entities.filter(({ id }) => !coins.has(id)) };
  const played = attempt({ ...level, scene, rules: { ...level.rules, collectible_ids: [] } });
  return played && tapeOf(played);
}

/** Il giro da guardare, con le monete: del primo giocatore, o del secondo se il primo non ci arriva. */
export function fullTour(level: Level): Tour | null {
  const found = tour(level);
  if (found) return found;
  const played = attempt(level);
  if (!played) return null;
  const tape = tapeOf(played);
  return { tape, duration_s: tape.length / TICK_RATE, collected: played.taken };
}
