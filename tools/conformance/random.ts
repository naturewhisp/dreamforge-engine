/**
 * Prova su stanze casuali, con esito calcolato per costruzione.
 * Uso: `npm run conformance:random -- <seme> <stanze>`.
 *
 * Ogni stanza è una griglia di celle larghe abbastanza da separare le pile: ciò che accade in una
 * cella non tocca le altre, quindi l'insieme esatto dei difetti è noto senza calcolare geometrie.
 */
import { verify, type Entity, type Primitive, type Quaternion, type Scene, type Vec3 } from '../../engine-core/web/src/index.ts';

const CELL = 1;
const ROW = 6;
const TOLERANCE = 0.005;
const round = (value: number): number => Math.round(value * 1e6) / 1e6 + 0;

export interface RandomResult { rooms: number; objects: number; defects: number; missed: number; falseAlarms: number; worstError: number; examples: string[] }

export function randomTrial(seed: number, rooms: number): RandomResult {
  let state = seed >>> 0;
  const next = (low = 0, high = 1): number => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return low + ((high - low) * state) / 2 ** 32;
  };
  const total: RandomResult = { rooms, objects: 0, defects: 0, missed: 0, falseAlarms: 0, worstError: 0, examples: [] };

  for (let room = 0; room < rooms; room++) {
    const entities: Entity[] = [{
      id: 'floor_01', semantic_class: 'floor', mesh: { primitive: 'plane' }, material_id: 'mat_plain', body: 'static', support: { type: 'none' },
      transform: { position: [0, 0, 0], rotation: [0, 0, 0, 1], scale: [ROW * CELL + 2, 1, ROW * CELL + 2] },
    }];
    /** Difetti attesi, con la misura esatta. */
    const expected = new Map<string, number>();

    for (let cell = 0; cell < ROW * ROW; cell++) {
      const center: [number, number] = [((cell % ROW) - (ROW - 1) / 2) * CELL, (Math.floor(cell / ROW) - (ROW - 1) / 2) * CELL];
      let below = 'floor_01';
      let top = 0;
      const levels = 1 + Math.floor(next(0, 3));
      for (let level = 0; level < levels; level++) {
        const last = level === levels - 1;
        // Solo l'ultimo oggetto della pila può essere tondo: gli altri devono avere la cima piatta.
        const primitive = (last ? ['cube', 'cylinder', 'sphere', 'capsule'] : ['cube', 'cylinder'])[Math.floor(next(0, last ? 4 : 2))] as Primitive;
        const width = round(next(0.15, 0.5));
        const height = primitive === 'cube' || primitive === 'cylinder' ? round(next(0.1, 0.8)) : width;
        const scale: Vec3 = [width, height, primitive === 'cube' ? round(next(0.15, 0.5)) : width];
        const id = `item_${cell}_${level}`;
        // Il difetto va solo sull'ultimo oggetto della pila, così non ne provoca altri.
        const kind = last ? Math.floor(next(0, 4)) : 0;
        const size = round(next(0.006, 0.05));
        const shift = kind === 1 ? size : kind === 2 ? -size : round(next(-0.0035, 0.0035)) * (last ? 1 : 0);
        if (kind === 1) expected.set(`support:${id}`, size);
        if (kind === 2) expected.set(`penetration:${[id, below].sort().join('+')}`, size);
        const half = next(0, Math.PI);
        const rotation: Quaternion = [0, round(Math.sin(half)), 0, round(Math.cos(half))];
        entities.push({
          id, semantic_class: 'crate', mesh: { primitive }, material_id: 'mat_plain', body: 'dynamic', support: { type: 'surface', target_id: below },
          transform: { position: [round(center[0] + next(-0.02, 0.02)), round(top + height / 2 + shift), round(center[1] + next(-0.02, 0.02))], rotation, scale },
        });
        top = round(top + height);
        below = id;
        total.objects++;
      }
    }
    const scene: Scene = {
      schema_version: '0.1', scene_id: 'random_room', seed: room, bounds: { min: [-6, -1, -6], max: [6, 6, 6] },
      environment: { ambient_color: [1, 1, 1], ambient_intensity: 0.3 },
      materials: [{ id: 'mat_plain', base_color: [0.7, 0.7, 0.7], roughness: 0.8, metallic: 0 }], entities, lights: [],
      cameras: [{ id: 'cam_main', position: [5, 4, 5], target: [0, 0, 0], fov_y_deg: 50, near: 0.1, far: 30 }],
    };
    const found = new Map(verify(scene, { reportId: 'ver_random' }).checks
      .filter(({ check, status }) => status === 'fail' && (check === 'support' || check === 'penetration'))
      .map(({ check, entity_ids, measured }) => [`${check}:${(check === 'support' ? entity_ids.slice(0, 1) : entity_ids).join('+')}`, measured]));
    total.defects += expected.size;
    for (const [defect, size] of expected) {
      const measured = found.get(defect);
      if (measured === undefined || measured === null) { total.missed++; total.examples.push(`stanza ${room}, non visto: ${defect} (${size} m)`); }
      else total.worstError = Math.max(total.worstError, Math.abs(measured - size));
    }
    for (const [defect, measured] of found) {
      if (!expected.has(defect)) { total.falseAlarms++; total.examples.push(`stanza ${room}, falso allarme: ${defect} (${measured} m)`); }
    }
  }
  total.examples.splice(10);
  return total;
}

if (process.argv[1]?.endsWith('random.ts')) {
  const [seed = 1, rooms = 200] = process.argv.slice(2).map(Number);
  const started = performance.now();
  const result = randomTrial(seed, rooms);
  console.log({ seed, tolerance_m: TOLERANCE, ...result, ms_per_room: Math.round((performance.now() - started) / rooms) });
  if (result.missed + result.falseAlarms > 0) process.exitCode = 1;
}
