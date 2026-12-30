/**
 * Il ponte tra le regole di un progetto e lo studio che costruisce livelli: quali manopole si possono girare, e quali
 * misure può usare un limite. Il formato delle regole è del metodo; queste due liste sono di questo mestiere.
 */
import { TICK_RATE, type PlaytestReport } from '@dreamforge/engine-web';
import { loadRules, type Measures, type Rules } from '../../method/rules.ts';

export const KNOBS = ['regression_tolerance'] as const;
export const loadProjectRules = (file: string): Rules => loadRules(file, KNOBS);

/** Sotto questa componente una direzione è diritta, non di spigolo. */
const DIAGONAL = 0.3;

export function levelMeasures({ edges, duration_s, collectibles }: Pick<PlaytestReport, 'edges' | 'duration_s' | 'collectibles'>): Measures {
  const busy = edges.filter(({ mechanic }) => mechanic === 'hazard' || mechanic === 'mover').map(({ start_tick }) => start_tick / TICK_RATE);
  // Verso una piattaforma mobile la direzione cambia di continuo: lo spigolo si giudica solo tra tetti fermi.
  const corner = edges.find(({ heading: [x, z], gap, mechanic }) => mechanic !== 'mover' && Math.abs(x) > DIAGONAL && Math.abs(z) > DIAGONAL && gap > 0);
  return {
    duration_s,
    /** Il tratto più lungo senza spuntoni né piattaforme mobili. */
    longest_empty_s: Math.max(...[...busy, duration_s].map((time, index, all) => time - (all[index - 1] ?? 0))),
    longest_gap_m: Math.max(0, ...edges.map(({ gap }) => gap)),
    /** Zero se non ce ne sono. */
    first_corner_gap_m: corner?.gap ?? 0,
    hardest_passage: Math.max(0, ...edges.map(({ success_rate }) => 1 - success_rate)),
    coins: collectibles.filter(({ reachable }) => reachable).length,
  };
}
