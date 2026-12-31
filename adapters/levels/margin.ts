/**
 * Quanto oltre gli spuntoni si atterra, in metri. Prenderli è raro: contare solo quelli vuol dire buttare quasi tutto ciò
 * che una partita dice. Chi atterra a due dita dagli spuntoni e chi li passa con comodo non hanno giocato allo stesso modo.
 */
import { GameSimulation, type Level, type PlayRecord } from '@dreamforge/engine-web';

export interface Crossing {
  /** La fila di spuntoni. */
  row: string;
  /** Metri tra il bordo degli spuntoni e l'atterraggio. Zero o meno: presi. */
  margin: number;
  /** Com'è finita: sul tetto, sugli spuntoni, o oltre il bordo del tetto. */
  end: 'tetto' | 'spuntoni' | 'oltre';
}
/** Sotto questa velocità non si sta scavalcando: ci si sta aggiustando. */
const RUNNING = 1;

/** Il primo passaggio in salto su ogni fila di spuntoni: i tentativi dopo una caduta sono già un'altra cosa. */
export function crossings(level: Level, { inputs }: PlayRecord): Crossing[] {
  const box = (id: string) => level.scene.entities.find((entity) => entity.id === id)?.transform;
  const sim = new GameSimulation(level);
  const found = new Map<string, Crossing>();
  let flying: { row: string; axis: 0 | 2; side: number; far: number; ticks: number } | null = null;
  try {
    for (const [x, z, jump, ticks] of inputs) for (let tick = 0; tick < ticks; tick++) {
      const { ground, position } = sim.state;
      const before = [...position];
      sim.step({ x, z, jump: jump === 1 });
      const { state, events } = sim;
      if (events.includes('jump') && ground?.startsWith('platform_')) {
        const row = `hazard_${ground.split('_')[1]}`;
        const spikes = level.rules.hazard_ids.includes(row) ? box(row) : undefined;
        if (spikes && !found.has(row)) {
          // La fila sbarra la strada: si attraversa lungo il suo lato corto.
          const axis = spikes.scale[0] < spikes.scale[2] ? 0 : 2;
          const [ahead, speed] = [spikes.position[axis] - before[axis]!, state.velocity[axis]];
          const half = spikes.scale[axis] / 2;
          if (Math.abs(ahead) > half && Math.sign(speed) === Math.sign(ahead) && Math.abs(speed) > RUNNING) flying = { row, axis, side: Math.sign(ahead), far: spikes.position[axis] + Math.sign(ahead) * half, ticks: 0 };
        }
      }
      if (!flying) continue;
      flying.ticks++;
      const { row, axis, side, far } = flying;
      const roof = `platform_${row.split('_')[1]}`;
      if (events.includes('death')) {
        const reached = (before[axis]! - far) * side;
        const { position: center, scale } = box(roof)!;
        const over = (before[axis]! - center[axis]) * side > scale[axis] / 2;
        found.set(row, { row, margin: over ? reached : Math.min(0, reached), end: over ? 'oltre' : 'spuntoni' });
        flying = null;
      } else if (state.grounded && flying.ticks > 5) {
        const margin = (state.position[axis] - far) * side;
        // Ricadere prima della fila, o saltare di lato su un'altra piattaforma, non è un passaggio.
        if (margin > 0) found.set(row, { row, margin, end: state.ground === roof ? 'tetto' : 'oltre' });
        flying = null;
      }
    }
  } finally {
    sim.dispose();
  }
  return [...found.values()];
}
