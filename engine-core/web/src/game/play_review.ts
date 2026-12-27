import { validateContract } from '../schema.ts';
import { levelHash } from './level_delta.ts';
import type { PlayRecord } from './play_record.ts';
import { GameSimulation, RULES_VERSION } from './simulation.ts';
import type { Level } from './types.ts';

export interface PlayReview {
  /** Perché la partita non è valida, o `null`. */
  problem: string | null;
  /** Ogni caduta con l'ultima superficie toccata prima. */
  falls: { tick: number; after: string | null }[];
  /** Dove si trovava chi ha smesso. `null` se ha finito. */
  left_at: string | null;
}

/** Rigioca una partita e controlla che dia ciò che dichiara. */
export function replayPlay(level: Level, record: PlayRecord): PlayReview {
  const refused = (problem: string): PlayReview => ({ problem, falls: [], left_at: null });
  const errors = validateContract('play_record', record);
  if (errors.length > 0) return refused(`file non valido: ${errors[0]!.path || '/'} ${errors[0]!.message}`);
  const { level_hash, rules_version, inputs, outcome } = record;
  if (level_hash !== levelHash(level)) return refused('la partita riguarda un altro livello');
  if (rules_version !== RULES_VERSION) return refused(`la partita usa le regole ${rules_version}, il gioco ora ha le ${RULES_VERSION}`);
  const sim = new GameSimulation(level);
  const falls: PlayReview['falls'] = [];
  let after: string | null = null;
  try {
    for (const [x, z, jump, ticks] of inputs) {
      for (let tick = 0; tick < ticks; tick++) {
        sim.step({ x, z, jump: jump === 1 });
        if (sim.events.includes('death')) falls.push({ tick: sim.state.tick, after });
        else after = sim.state.ground ?? after;
      }
    }
    const { status, tick, deaths, collected } = sim.state;
    const different = [
      ['esito', status === 'completed' ? 'completed' : 'abandoned', outcome.status], ['durata', tick, outcome.ticks], ['cadute', deaths, outcome.deaths], ['oggetti raccolti', collected.join(), outcome.collected.join()],
    ].filter(([, found, declared]) => found !== declared).map(([what, found, declared]) => `${what}: dichiarato ${declared}, rigiocato ${found}`);
    return { problem: different.length > 0 ? different.join('; ') : null, falls, left_at: status === 'completed' ? null : after };
  } finally {
    sim.dispose();
  }
}
