/**
 * Scheda di valutazione di un livello.
 *
 * Prima i requisiti: scena corretta, livello che si può finire, nessun vicolo cieco, traguardo in
 * vista. Poi un voto da 0 a 1 per ogni aspetto misurabile. I voti sono indicatori: dicono se il
 * livello rispetta il concept, non se diverte. Quello resta al critic e, soprattutto, a chi gioca.
 */
import { boundingBox, separation } from '../geometry.ts';
import type { Scene, Vec3, VerificationReport } from '../types.ts';
import { DISTANCE_TOLERANCE, MIN_VISIBLE, verify, type Target } from '../verifier.ts';
import { visibleFraction } from '../visibility.ts';
import { CAMERA, gameCamera } from './camera.ts';
import { checkLevel } from './level.ts';
import { playtest, type EdgeReport, type PlaytestReport } from './playtest.ts';
import { showWay } from '../play/second_opinion.ts';
import { moverPosition } from './simulation.ts';
import type { GameConcept, Level } from './types.ts';

export const ASPECTS = ['difficulty', 'variety', 'pacing', 'exploration', 'readability'] as const;
export type Aspect = (typeof ASPECTS)[number];

const WEIGHTS: Record<Aspect, number> = { difficulty: 0.3, variety: 0.25, pacing: 0.15, exploration: 0.15, readability: 0.15 };
/** Sotto questo numero di passaggi un livello è troppo breve per avere una curva. */
const MIN_EDGES = 5;
const DIFFICULTY_SCALE = 0.5;
const VARIETY_TARGET = 8;
const VISIBLE_CONE = 0.35;

export interface Scorecard {
  /** Motivi per cui il livello non è accettabile. Vuoto se è tutto a posto. */
  blocked_by: string[];
  aspects: Record<Aspect, number>;
  total: number;
  playtest: PlaytestReport | null;
  verification: VerificationReport | null;
}

export interface EvaluateOptions {
  seed?: number;
  trials?: number;
  /** Scena approvata di partenza: i difetti che c'erano già non bloccano. */
  base?: Scene;
  targets?: Target[];
  maxEntities?: number;
}

export function evaluateLevel(level: Level, concept: GameConcept, { base, targets, maxEntities, ...options }: EvaluateOptions = {}): Scorecard {
  let verification: VerificationReport | null = null;
  const blocked = (reasons: string[], report: PlaytestReport | null = null): Scorecard => ({
    blocked_by: reasons, aspects: { difficulty: 0, variety: 0, pacing: 0, exploration: 0, readability: 0 }, total: 0, playtest: report, verification,
  });
  const errors = checkLevel(level);
  if (errors.length > 0) return blocked(errors.map(({ path, message }) => `${path}: ${message}`));
  verification = verify(level.scene, { reportId: `ver_${level.level_id}`, ...(base ? { base } : {}), ...(targets ? { targets } : {}), ...(maxEntities ? { maxEntities } : {}) });
  const defects = verification.checks.filter(({ status, origin }) => status === 'fail' && origin !== 'inherited').map(({ check, quantity, entity_ids }) => `${check}.${quantity}: ${entity_ids.join(', ')}`);
  defects.push(...moverCollisions(level));
  if (defects.length > 0) return blocked(defects);
  // Prima di buttare un livello si sente un secondo parere (ADR-044).
  const report = playtest(level, { show: showWay, ...options });
  if (!report.completable) return blocked([report.reason!], report);
  if (report.dead_ends.length > 0) return blocked(report.dead_ends.map((id) => `vicolo cieco: da ${id} non si arriva più al traguardo`), report);
  const hidden = hiddenGoal(report.edges, level);
  if (hidden) return blocked([hidden], report);

  const aspects: Record<Aspect, number> = {
    difficulty: difficulty(report.edges, concept),
    variety: variety(report.edges),
    pacing: clamp(1 - Math.abs(report.duration_s - concept.target_time_s) / concept.target_time_s),
    exploration: exploration(report, concept),
    readability: readability(report.edges, level),
  };
  for (const aspect of ASPECTS) aspects[aspect] = Math.round(aspects[aspect] * 1000) / 1000;
  const total = ASPECTS.reduce((sum, aspect) => sum + aspects[aspect] * WEIGHTS[aspect], 0);
  return { blocked_by: [], aspects, total: Math.round(total * 1000) / 1000, playtest: report, verification };
}

const clamp = (value: number): number => Math.max(0, Math.min(1, value));
const average = (values: number[]): number => (values.length === 0 ? 0 : values.reduce((sum, value) => sum + value, 0) / values.length);

/** Una piattaforma mobile non deve attraversarne altre lungo la corsa. */
function moverCollisions({ scene, rules }: Level): string[] {
  const triggers = new Set([rules.goal_id, ...rules.hazard_ids, ...rules.collectible_ids]);
  return rules.movers.flatMap((mover) => {
    const entity = scene.entities.find(({ id }) => id === mover.entity_id)!;
    const others = scene.entities.filter(({ id }) => id !== mover.entity_id && !triggers.has(id));
    const hit = others.find((other) => Array.from({ length: 25 }, (_, step) => {
      const position = moverPosition(entity.transform.position, { ...mover, phase: 0 }, (step / 48) * mover.period_s * 60);
      return separation({ ...entity, transform: { ...entity.transform, position } }, other, 0) ?? 0;
    }).some((distance) => distance < -DISTANCE_TOLERANCE));
    return hit ? [`${mover.entity_id} urta ${hit.id} lungo la corsa`] : [];
  });
}

/** Quanto la difficoltà misurata segue quella chiesta dal concept, dal primo all'ultimo passaggio. */
export function targetDifficulty(index: number, count: number, { difficulty: { start, end } }: GameConcept): number {
  return count < 2 ? start : start + ((end - start) * index) / (count - 1);
}

function difficulty(edges: EdgeReport[], concept: GameConcept): number {
  const error = average(edges.map(({ success_rate }, index) => Math.abs(1 - success_rate - targetDifficulty(index, edges.length, concept))));
  return clamp(1 - error / DIFFICULTY_SCALE) * Math.min(1, edges.length / MIN_EDGES);
}

/** Tipo di passaggio: come si supera, quanto è largo, se sale o scende, se si gira. */
function signature(edge: EdgeReport, previous: EdgeReport | undefined): string {
  const width = edge.gap < 1.5 ? 'corto' : edge.gap < 3 ? 'medio' : 'lungo';
  const slope = edge.rise > 0.3 ? 'sale' : edge.rise < -0.3 ? 'scende' : 'piano';
  const turn = previous ? previous.heading[0] * edge.heading[1] - previous.heading[1] * edge.heading[0] : 0;
  return [edge.mechanic, width, slope, turn > 0.35 ? 'destra' : turn < -0.35 ? 'sinistra' : 'dritto'].join('-');
}

function variety(edges: EdgeReport[]): number {
  const kinds = edges.map((edge, index) => signature(edge, edges[index - 1]));
  const repeats = kinds.filter((kind, index) => index > 0 && kind === kinds[index - 1]).length;
  return clamp(new Set(kinds).size / VARIETY_TARGET - (0.5 * repeats) / Math.max(1, kinds.length));
}

/** Premia ciò che si può prendere facendo una deviazione. Ciò che non si può prendere è un difetto. */
function exploration({ collectibles }: PlaytestReport, { optional_collectibles }: GameConcept): number {
  if (optional_collectibles === 0) return 1;
  const optional = collectibles.filter(({ reachable, on_path }) => reachable && !on_path).length;
  const lost = collectibles.filter(({ reachable }) => !reachable).length;
  return clamp((optional - lost) / optional_collectibles);
}

/** Dall'ultimo passaggio il traguardo deve vedersi: altrimenti chi gioca non sa di essere arrivato. */
function hiddenGoal(edges: EdgeReport[], { scene, rules }: Level): string | null {
  const last = edges.at(-1);
  if (!last) return null;
  const seen = visibleFraction(scene.entities, rules.goal_id, gameCamera('cam_last', last.start, last.heading));
  return seen >= MIN_VISIBLE ? null : `traguardo nascosto: dall’ultimo passaggio se ne vede il ${Math.round(seen * 100)}%`;
}

/** Quota di passaggi in cui, arrivando, la meta successiva è inquadrata e non è coperta. */
function readability(edges: EdgeReport[], { scene, rules }: Level): number {
  const triggers = new Set([rules.goal_id, ...rules.hazard_ids, ...rules.collectible_ids]);
  const boxes = scene.entities.filter(({ id }) => !triggers.has(id)).map((entity) => ({ id: entity.id, ...boundingBox(entity) }));
  return average(edges.map((edge, index) => {
    const [hx, hz] = (edges[index - 1] ?? edge).heading;
    const camera: Vec3 = [edge.start[0] - hx * CAMERA.distance, edge.start[1] + CAMERA.height, edge.start[2] - hz * CAMERA.distance];
    const box = boxes.find(({ id }) => id === edge.to)!;
    const target: Vec3 = [(box.min[0] + box.max[0]) / 2, box.max[1], (box.min[2] + box.max[2]) / 2];
    const [dx, dz] = [target[0] - camera[0], target[2] - camera[2]];
    const facing = (dx * hx + dz * hz) / (Math.hypot(dx, dz) || 1);
    if (facing < VISIBLE_CONE) return 0;
    const hidden = boxes.some(({ id, min, max }) => id !== edge.to && id !== edge.from && crosses(camera, target, min, max));
    return hidden ? 0.3 : facing > 0.7 ? 1 : 0.7;
  }));
}

function crosses(from: Vec3, to: Vec3, min: Vec3, max: Vec3): boolean {
  let [enter, exit] = [0, 1];
  for (const axis of [0, 1, 2] as const) {
    const delta = to[axis] - from[axis];
    if (Math.abs(delta) < 1e-9) {
      if (from[axis] < min[axis] || from[axis] > max[axis]) return false;
      continue;
    }
    const [a, b] = [(min[axis] - from[axis]) / delta, (max[axis] - from[axis]) / delta];
    enter = Math.max(enter, Math.min(a, b));
    exit = Math.min(exit, Math.max(a, b));
  }
  return enter <= exit;
}
