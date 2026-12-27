/**
 * Prova `resolve_penetration` su mucchi casuali di oggetti che si compenetrano.
 *
 * Dopo ogni chiamata il verificatore deve trovare risolta quella coppia e nessun difetto nuovo. Una
 * ricerca a forza bruta su 180 direzioni dice se lo spostamento è davvero breve, e se un rifiuto
 * era giustificato.
 * Uso: `npm run conformance:separate -- <seme> <scene>`.
 */
import { pathToFileURL } from 'node:url';
import { applyDelta, stateHash, verify, type Entity, type Primitive, type Quaternion, type Scene, type Vec3 } from '@dreamforge/engine-web';

export interface SeparateTrial { scenes: number; calls: number; solved: number; refused: number; unjustified: number; broken: number; /** Metri percorsi in più rispetto alla via più breve. */ worst_excess: number; examples: string[] }

const SLACK = 0.008;
const round = (value: number): number => Math.round(value * 1e6) / 1e6 + 0;

export function separateTrial(seed: number, scenes: number, { compare = true } = {}): SeparateTrial {
  let state = seed >>> 0;
  const between = (low: number, high: number): number => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return low + ((high - low) * state) / 2 ** 32;
  };
  const trial: SeparateTrial = { scenes, calls: 0, solved: 0, refused: 0, unjustified: 0, broken: 0, worst_excess: 0, examples: [] };
  const note = (text: string) => trial.examples.length < 8 && trial.examples.push(text);

  for (let index = 0; index < scenes; index++) {
    let scene = heap(between);
    for (let round_ = 0; round_ < 6; round_++) {
      const pair = penetrations(scene).at(0);
      if (!pair) break;
      const [id, other] = pair as [string, string];
      trial.calls++;
      const result = applyDelta(scene, {
        schema_version: '0.1', delta_id: 'delta_random', scene_id: scene.scene_id, base_state_hash: stateHash(scene), extends_attempt_id: null,
        author: { role: 'architect', model_profile_id: 'mock', prompt_version_id: 'architect_001' }, intent: 'Separa',
        operations: [{ op: 'call_skill', skill_id: 'resolve_penetration', args: { entity_id: id, other_id: other } }],
      });
      const best = compare ? bruteForce(scene, id, other) : null;
      if (!result.ok) {
        trial.refused++;
        if (best !== null) { trial.unjustified++; note(`scena ${index}: ${id} da ${other} rifiutato (${result.error.message}), ma bastavano ${best.toFixed(3)} m`); }
        break;
      }
      const problems = verify(result.scene, { reportId: 'ver_random', base: scene }).checks.filter(({ status, origin }) => status === 'fail' && origin !== 'inherited');
      const still = penetrations(result.scene).some(([a, b]) => a === id && b === other);
      if (problems.length > 0 || still) { trial.broken++; note(`scena ${index}: ${id} da ${other}: ${still ? 'ancora compenetrati ' : ''}${problems.map(({ check, entity_ids, measured }) => `${check} ${entity_ids.join('+')} ${measured}`).join('; ')}`); break; }
      trial.solved++;
      const [before, after] = [scene, result.scene].map((which) => which.entities.find((entity) => entity.id === id)!.transform.position) as [Vec3, Vec3];
      const length = Math.hypot(...after.map((value, axis) => value - before[axis]!));
      // La forza bruta si ferma appena sotto la tolleranza di 5 mm; la skill lascia un millimetro libero.
      const excess = best === null ? 0 : length - best! - SLACK;
      if (excess > trial.worst_excess) trial.worst_excess = round(excess);
      if (excess > 0.05) note(`scena ${index}: ${id} da ${other}: ${length.toFixed(3)} m, ne bastavano ${best!.toFixed(3)}`);
      scene = result.scene;
    }
  }
  return trial;
}

const penetrations = (scene: Scene): string[][] => verify(scene, { reportId: 'ver_random' }).checks.filter(({ check, status }) => check === 'penetration' && status === 'fail').map(({ entity_ids }) => entity_ids);

/** Da 3 a 8 oggetti sul pavimento, abbastanza fitti da toccarsi. */
function heap(between: (low: number, high: number) => number): Scene {
  const entities: Entity[] = [{
    id: 'floor_01', semantic_class: 'floor', mesh: { primitive: 'plane' }, material_id: 'mat_plain', body: 'static', support: { type: 'none' },
    transform: { position: [0, 0, 0], rotation: [0, 0, 0, 1], scale: [8, 1, 8] },
  }];
  const count = Math.floor(between(3, 9));
  for (let index = 0; index < count; index++) {
    const primitive = (['cube', 'cube', 'cylinder', 'sphere', 'capsule'] as const)[Math.floor(between(0, 5))] as Primitive;
    const width = between(0.3, 0.9);
    const height = primitive === 'cube' || primitive === 'cylinder' ? between(0.2, 1.2) : width;
    const half = between(0, Math.PI);
    const rotation: Quaternion = [0, round(Math.sin(half)), 0, round(Math.cos(half))];
    entities.push({
      id: `item_${index}`, semantic_class: 'crate', mesh: { primitive }, material_id: 'mat_plain', body: 'dynamic', support: { type: 'surface', target_id: 'floor_01' },
      transform: { position: [round(between(-1.1, 1.1)), round(height / 2), round(between(-1.1, 1.1))], rotation, scale: [round(width), round(height), round(primitive === 'cube' ? between(0.3, 0.9) : width)] },
    });
  }
  return {
    schema_version: '0.1', scene_id: 'random_heap', seed: 1, bounds: { min: [-4, -1, -4], max: [4, 6, 4] }, environment: { ambient_color: [1, 1, 1], ambient_intensity: 0.3 },
    materials: [{ id: 'mat_plain', base_color: [0.7, 0.7, 0.7], roughness: 0.8, metallic: 0 }], entities, lights: [],
    cameras: [{ id: 'cam_main', position: [4, 3, 4], target: [0, 0, 0], fov_y_deg: 50, near: 0.1, far: 30 }],
  };
}

/** Il più breve spostamento orizzontale che separa la coppia senza difetti nuovi, o `null` se non c'è. */
function bruteForce(scene: Scene, id: string, other: string): number | null {
  let best: number | null = null;
  const free = (dx: number, dz: number): 'overlaps' | 'worse' | 'free' => {
    const next = structuredClone(scene);
    const { position } = next.entities.find((entity) => entity.id === id)!.transform;
    position[0] += dx;
    position[2] += dz;
    const { checks } = verify(next, { reportId: 'ver_brute', base: scene });
    if (checks.some(({ check, status, entity_ids }) => check === 'penetration' && status === 'fail' && entity_ids[0] === id && entity_ids[1] === other)) return 'overlaps';
    return checks.some(({ status, origin }) => status === 'fail' && origin !== 'inherited') ? 'worse' : 'free';
  };
  for (let step = 0; step < 180; step++) {
    const angle = (step * Math.PI) / 90;
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    let low = 0;
    let high: number = best ?? 2;
    if (free(cos * high, sin * high) === 'overlaps') continue;
    while (high - low > 0.002) {
      const middle = (low + high) / 2;
      if (free(cos * middle, sin * middle) === 'overlaps') low = middle;
      else high = middle;
    }
    if (free(cos * high, sin * high) === 'free') best = high;
  }
  return best;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [seed = 1, count = 100] = process.argv.slice(2).map(Number);
  const started = Date.now();
  const { examples, ...numbers } = separateTrial(seed, count);
  console.log(JSON.stringify(numbers), `${Math.round((Date.now() - started) / 1000)} s`);
  examples.forEach((example) => console.log(`  ${example}`));
  if (numbers.broken + numbers.unjustified > 0) process.exitCode = 1;
}
