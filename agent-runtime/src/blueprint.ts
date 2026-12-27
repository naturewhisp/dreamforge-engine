/** Progetto compatto di un livello: una sequenza di passaggi, da cui si ricava il livello completo. */
import type { Entity, GameConcept, Level, Mover, Vec3 } from '@dreamforge/engine-web';

export interface Detour { side: 1 | -1; gap: number; rise: number }

export interface Step {
  /** Direzione da 0 a 7, a passi di 45 gradi. Zero è +X, due è +Z. */
  direction: number;
  gap: number;
  rise: number;
  width: number;
  depth: number;
  hazard: boolean;
  /** Quanto si sposta in avanti e indietro, in metri. Zero se è ferma. */
  travel: number;
  detour: Detour | null;
}

export interface Blueprint { seed: number; steps: Step[] }

const DIAGONAL = 0.707107;
const DIRECTIONS: [number, number][] = [[1, 0], [DIAGONAL, DIAGONAL], [0, 1], [-DIAGONAL, DIAGONAL], [-1, 0], [-DIAGONAL, -DIAGONAL], [0, -1], [DIAGONAL, -DIAGONAL]];
const THICKNESS = 3;
const MOVER_THICKNESS = 0.5;
const MOVER_PERIOD = 5;
const START: Pick<Step, 'width' | 'depth'> = { width: 5, depth: 5 };
const round = (value: number): number => Math.round(value * 1000) / 1000 + 0;

/** Centro del blocco successivo, lasciando esattamente `gap` metri di vuoto nella direzione scelta. */
function next(from: Vec3, a: Pick<Step, 'width' | 'depth'>, b: Pick<Step, 'width' | 'depth'>, direction: number, gap: number, rise: number): Vec3 {
  const [dx, dz] = DIRECTIONS[((direction % 8) + 8) % 8]!;
  const x = dx === 0 ? 0 : Math.sign(dx) * ((a.width + b.width) / 2 + gap * Math.abs(dx));
  const z = dz === 0 ? 0 : Math.sign(dz) * ((a.depth + b.depth) / 2 + gap * Math.abs(dz));
  return [round(from[0] + x), round(from[1] + rise), round(from[2] + z)];
}

/** Compone il livello. Le quote si riferiscono alla faccia superiore delle piattaforme. */
export function compile({ seed, steps }: Blueprint, concept: GameConcept, levelId: string): Level {
  const entities: Entity[] = [];
  const movers: Mover[] = [];
  const [hazards, collectibles]: [string[], string[]] = [[], []];
  const name = (kind: string, index: number) => `${kind}_${String(index).padStart(2, '0')}`;
  const add = (id: string, semantic_class: string, material_id: string, top: Vec3, scale: Vec3, on?: string) =>
    entities.push({
      id, semantic_class, material_id, mesh: { primitive: 'cube' }, body: 'static',
      transform: { position: [top[0], round(top[1] - scale[1] / 2), top[2]], rotation: [0, 0, 0, 1], scale },
      support: on ? { type: 'surface', target_id: on } : { type: 'none' },
    });

  let at: Vec3 = [0, 0, 0];
  let size = START;
  add(name('platform', 0), 'platform', 'mat_roof', at, [size.width, THICKNESS, size.depth]);
  steps.forEach((step, index) => {
    const id = name('platform', index + 1);
    at = next(at, size, step, step.direction, step.gap, step.rise);
    size = step;
    if (step.travel > 0) {
      const [dx, dz] = DIRECTIONS[(step.direction + 2) % 8]!;
      add(id, 'platform', 'mat_mover', at, [step.width, MOVER_THICKNESS, step.depth]);
      movers.push({ entity_id: id, offset: [round(dx * step.travel), 0, round(dz * step.travel)], period_s: MOVER_PERIOD, phase: 0 });
    } else add(id, 'platform', 'mat_roof', at, [step.width, THICKNESS, step.depth]);
    if (step.hazard) {
      const along = DIRECTIONS[(steps[index + 1]?.direction ?? step.direction) % 8]!;
      const alongX = Math.abs(along[0]) >= Math.abs(along[1]);
      const spikes: Vec3 = alongX ? [0.5, 0.35, step.depth] : [step.width, 0.35, 0.5];
      const hazard = name('hazard', index + 1);
      add(hazard, 'hazard', 'mat_hazard', [at[0], at[1] + spikes[1], at[2]], spikes, id);
      hazards.push(hazard);
    }
    if (step.detour) {
      const { side, gap, rise } = step.detour;
      const ledge = { width: 2.4, depth: 2.4 };
      const place = next(at, step, ledge, step.direction + 2 * side + 8, gap, rise);
      add(name('ledge', index + 1), 'platform', 'mat_ledge', place, [ledge.width, 1.5, ledge.depth]);
      const coin = name('coin', index + 1);
      add(coin, 'collectible', 'mat_coin', [place[0], round(place[1] + 1.2), place[2]], [0.5, 0.5, 0.5]);
      collectibles.push(coin);
    }
  });
  const last = name('platform', steps.length);
  add('goal_01', 'goal', 'mat_goal', [at[0], at[1] + 2.4, at[2]], [0.8, 2.4, 0.8], last);

  const reach = entities.map(({ transform: { position } }) => position);
  const low = (axis: 0 | 1 | 2) => Math.min(...reach.map((position) => position[axis]));
  const high = (axis: 0 | 1 | 2) => Math.max(...reach.map((position) => position[axis]));
  return {
    schema_version: '0.1', level_id: levelId, concept_id: concept.concept_id,
    scene: {
      schema_version: '0.1', scene_id: levelId, seed,
      bounds: { min: [round(low(0) - 20), round(low(1) - 8), round(low(2) - 20)], max: [round(high(0) + 20), round(high(1) + 12), round(high(2) + 20)] },
      environment: { ambient_color: [1, 0.93, 0.86], ambient_intensity: 0.7 },
      materials: [
        { id: 'mat_roof', base_color: [0.79, 0.42, 0.29], roughness: 0.85, metallic: 0 },
        { id: 'mat_ledge', base_color: [0.35, 0.55, 0.6], roughness: 0.8, metallic: 0 },
        { id: 'mat_mover', base_color: [0.95, 0.76, 0.35], roughness: 0.6, metallic: 0 },
        { id: 'mat_hazard', base_color: [0.35, 0.08, 0.22], roughness: 0.4, metallic: 0 },
        { id: 'mat_coin', base_color: [1, 0.82, 0.25], roughness: 0.25, metallic: 0.8 },
        { id: 'mat_goal', base_color: [0.98, 0.95, 0.85], roughness: 0.5, metallic: 0 },
      ],
      entities,
      lights: [{ id: 'sun_01', type: 'directional', direction: [-0.6, -0.7, -0.35], color: [1, 0.82, 0.62], intensity: 3 }],
      cameras: [{ id: 'cam_main', position: [-9, 6, 9], target: [6, 0, 0], fov_y_deg: 55, near: 0.1, far: 200 }],
    },
    rules: { player_spawn: [0, 0, 0], goal_id: 'goal_01', hazard_ids: hazards, collectible_ids: collectibles, movers },
  };
}
