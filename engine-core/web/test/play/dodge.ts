/**
 * Un piccolo gioco di schivate, solo per le prove: minacce che si annunciano e poi si accendono, come in Cymatica.
 * Serve a dimostrare che il giocatore non sa a che gioco gioca. **Non è Cymatica**, e i suoi numeri non parlano di lei.
 */
import type { Game, Limits, Move } from '../../src/play/player.ts';
import { Player } from '../../src/play/player.ts';

export interface Threat { id: string; bar: 'x' | 'y' | null; x: number; y: number; size: number; shown: number; lit: number; gone: number }
export interface Dodge { tick: number; x: number; y: number; hits: number; safe: number; threats: Threat[] }
interface Image { tick: number; x: number; y: number; threats: Threat[]; closest: number; hit: boolean }
interface Plan { dir: number; hold: number }

const [WIDE, HIGH, SPEED, BODY] = [16, 9, 6 / 60, 0.25];
/** Dopo un colpo si è intoccabili per un secondo: altrimenti una sbarra ne vale trenta. */
const MERCY = 60;
const DIRS = Array.from({ length: 8 }, (_, k) => [[1, 0], [0.7071, 0.7071], [0, 1], [-0.7071, 0.7071], [-1, 0], [-0.7071, -0.7071], [0, -1], [0.7071, -0.7071]][k]!);

/** Ondate di minacce: `warning` è il preavviso in passi, `crowd` quante per ondata. */
export function waves(seed: number, { warning, crowd, count = 30 }: { warning: number; crowd: number; count?: number }): Threat[] {
  let state = seed * 7919 + 1;
  const chance = () => { state = (Math.imul(state, 48271) >>> 0) % 2147483647; return state / 2147483647; };
  return Array.from({ length: count }, (_, wave) => Array.from({ length: crowd }, (_, one): Threat => {
    const [bar, lit] = [chance() < 0.4 ? (chance() < 0.5 ? 'x' as const : 'y' as const) : null, 90 + wave * 60];
    return { id: `${wave}.${one}`, bar, x: chance() * WIDE, y: chance() * HIGH, size: bar ? 1 : 1.7, shown: lit - warning, lit, gone: lit + 24 };
  })).flat();
}

/** Quanto manca a toccarla: negativo se ci si è dentro. */
const gap = ({ bar, x, y, size }: Threat, px: number, py: number) => (bar === 'x' ? Math.abs(px - x) : bar === 'y' ? Math.abs(py - y) : Math.hypot(px - x, py - y)) - size - BODY;
const walk = (at: { x: number; y: number }, dir: number) => {
  const [dx, dy] = dir < 0 ? [0, 0] : DIRS[dir]!;
  at.x = Math.max(BODY, Math.min(WIDE - BODY, at.x + dx! * SPEED));
  at.y = Math.max(BODY, Math.min(HIGH - BODY, at.y + dy! * SPEED));
};
const visible = ({ tick, threats }: Dodge) => threats.filter(({ shown, gone }) => shown <= tick && tick < gone);

export const dodging: Game<Dodge, Image, Plan> = {
  rest: { dir: -1 },
  // Un colpo qui non cambia dove si è: si continua a giocare.
  upset: () => false,
  look: (game) => ({ tick: game.tick, x: game.x, y: game.y, threats: visible(game), closest: Infinity, hit: false }),
  sights: (game) => visible(game).map(({ id }) => id),
  blur: (image, [a, b], noticed) => ({ ...image, x: image.x + a!, y: image.y + b!, threats: image.threats.filter(({ id }) => noticed(id)) }),
  copy: (image) => ({ ...image, closest: Infinity, hit: false }),
  imagine(image, { dir = -1 }) {
    walk(image, dir);
    image.tick++;
    for (const threat of image.threats) if (threat.lit <= image.tick && image.tick < threat.gone) image.closest = Math.min(image.closest, gap(threat, image.x, image.y));
    if (image.closest < 0) image.hit = true;
  },
  plans: () => [{ dir: -1, hold: 0 }, ...DIRS.flatMap((_, dir) => [8, 20, 40].map((hold) => ({ dir, hold })))],
  move: ({ dir, hold }, age) => ({ dir: age < hold ? dir : -1 }),
  looking: () => 0,
  settled: ({ hit }) => hit,
  // Colpito vale cinque secondi; stare vicino al centro lascia più vie d'uscita.
  cost: ({ hit, closest, x, y }) => ({ seconds: (hit ? 5 : 0) + 0.02 * Math.hypot(x - WIDE / 2, y - HIGH / 2), risk: Math.max(0, Math.min(1, 1 - closest / 0.6)) }),
};

export interface Outcome { hits: number; at: number[] }
export function dodge(threats: Threat[], act: (game: Dodge) => Move): Outcome {
  const game: Dodge = { tick: 0, x: WIDE / 2, y: HIGH / 2, hits: 0, safe: 0, threats };
  const at: number[] = [];
  const end = Math.max(...threats.map(({ gone }) => gone));
  while (game.tick < end) {
    walk(game, act(game).dir ?? -1);
    game.tick++;
    if (game.tick >= game.safe && threats.some((threat) => threat.lit <= game.tick && game.tick < threat.gone && gap(threat, game.x, game.y) < 0)) {
      at.push(game.tick);
      game.hits++;
      game.safe = game.tick + MERCY;
    }
  }
  return { hits: game.hits, at };
}
export const withLimits = (threats: Threat[], limits: Limits, seed: number): Outcome => {
  const player = new Player(dodging, limits, seed);
  return dodge(threats, (game) => player.act(game));
};
/** Il paragone minimo: scappa da ciò che è più vicino, senza immaginare niente. */
export const runAway = (threats: Threat[]): Outcome => dodge(threats, (game) => {
  const near = visible(game).filter((threat) => gap(threat, game.x, game.y) < 0.6).sort((a, b) => a.lit - b.lit)[0];
  if (!near) return { dir: -1 };
  const best = DIRS.map((_, dir) => { const at = { x: game.x, y: game.y }; for (let n = 0; n < 10; n++) walk(at, dir); return { dir, gap: gap(near, at.x, at.y) }; }).sort((a, b) => b.gap - a.gap)[0]!;
  return { dir: best.dir };
});
