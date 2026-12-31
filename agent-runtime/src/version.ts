/** Una versione da mostrare in un gioco: il livello, i suoi voti e due partite che lo dimostrano. */
import { evaluateLevel, fullTour, levelHash, type Aspect, type GameConcept, type Input, type Level } from '@dreamforge/engine-web';

type Tape = [x: number, z: number, jump: number, ticks: number][];
export interface Version { label: string; iteration: number; total: number; aspects: Record<Aspect, number>; duration_s: number; level_hash: string; level: Level; tape: Tape; tour: { tape: Tape; duration_s: number; collected: number } }

/** Comandi uguali di seguito diventano una sola voce con il numero di passi. */
function compress(tape: Input[]): Tape {
  const runs: Tape = [];
  for (const { x, z, jump } of tape) {
    const previous = runs.at(-1);
    if (previous && previous[0] === x && previous[1] === z && previous[2] === Number(jump)) previous[3]++;
    else runs.push([x, z, Number(jump), 1]);
  }
  return runs;
}

export function measureVersion(label: string, iteration: number, level: Level, concept: GameConcept): Version {
  // Si rimisura con altri errori simulati: il voto del ciclo premia anche i colpi di fortuna.
  const { blocked_by, playtest, total, aspects } = evaluateLevel(level, concept, { seed: 99, trials: 60 });
  if (!playtest?.completable || blocked_by.length > 0) throw new Error(`${label}: ${blocked_by.join('; ') || 'non si può finire'}`);
  // La strada breve prova che si può finire; il giro completo è la partita da guardare.
  const full = fullTour(level)!;
  return { label, iteration, total, aspects, duration_s: playtest.duration_s, level_hash: levelHash(level), level, tape: compress(playtest.tape), tour: { tape: compress(full.tape), duration_s: full.duration_s, collected: full.collected.length } };
}
