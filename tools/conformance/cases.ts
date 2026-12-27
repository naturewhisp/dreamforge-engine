/** Inserisce errori programmati nelle scene di base e ne calcola l'esito atteso per costruzione. */
import type { ClassCatalog, Entity } from '../../engine-core/web/src/types.ts';
import type { BaseScene } from './scenes.ts';

export interface Patch { path: string; value: unknown }

export interface ConformanceCase {
  case_id: string;
  alteration: string;
  /** Sostituzioni da applicare alla scena di base. */
  patch: Patch[];
  expected: {
    result: 'pass' | 'pass_with_unknowns' | 'fail';
    /** `controllo.grandezza:oggetto`, con entrambi gli oggetti per le compenetrazioni. */
    failures: string[];
    /** Valore atteso della misura, dove si conosce con esattezza. */
    measured?: number;
  };
}

export interface ConformanceFile extends BaseScene {
  split: 'calibration' | 'verification';
  cases: ConformanceCase[];
}

const round = (value: number): number => Math.round(value * 1e6) / 1e6 + 0;

export function buildFile(base: BaseScene, split: ConformanceFile['split'], catalog: ClassCatalog): ConformanceFile {
  const { scene, subject, neighbour, elsewhere } = base;
  const index = scene.entities.findIndex(({ id }) => id === subject);
  const entity = scene.entities[index]!;
  const other = scene.entities.find(({ id }) => id === neighbour)!;
  const support = entity.support as { target_id: string };
  const at = (field: string) => `/entities/${index}/${field}`;
  const [x, y, z] = entity.transform.position;
  const pair = (id: string) => `penetration.depth:${[subject, id].sort().join('+')}`;
  const cases: ConformanceCase[] = [];
  const add = (alteration: string, patch: Patch[], expected: ConformanceCase['expected']) =>
    cases.push({ case_id: `${scene.scene_id}_${alteration}`, alteration, patch, expected });
  const moveY = (by: number): Patch[] => [{ path: at('transform/position/1'), value: round(y + by) }];

  add('correct', [], { result: 'pass', failures: [] });
  add('lifted_2mm', moveY(0.002), { result: 'pass', failures: [], measured: 0.002 });
  add('lifted_1cm', moveY(0.01), { result: 'fail', failures: [`support.gap:${subject}`], measured: 0.01 });
  add('lifted_35cm', moveY(0.35), { result: 'fail', failures: [`support.gap:${subject}`], measured: 0.35 });
  add('sunk_1cm', moveY(-0.01), { result: 'fail', failures: [pair(support.target_id)], measured: 0.01 });
  add('sunk_4cm', moveY(-0.04), { result: 'fail', failures: [pair(support.target_id)], measured: 0.04 });

  const [ox, , oz] = other.transform.position;
  add('overlapping', [
    { path: at('transform/position/0'), value: round(ox + 0.02) },
    { path: at('transform/position/2'), value: round(oz + 0.01) },
  ], { result: 'fail', failures: [pair(neighbour)] });

  add('support_not_declared', [{ path: at('support'), value: { type: 'none' } }], { result: 'fail', failures: [`class.support_type:${subject}`] });
  add('floating_without_support', [...moveY(0.35), { path: at('support'), value: { type: 'none' } }], { result: 'fail', failures: [`class.support_type:${subject}`] });
  add('false_support', [{ path: at('support/target_id'), value: elsewhere }], { result: 'fail', failures: [`support.gap:${subject}`] });
  add('missing_support_target', [{ path: at('support/target_id'), value: 'nowhere_01' }], { result: 'fail', failures: ['schema.validity:'] });
  add('unknown_class', [{ path: at('semantic_class'), value: 'artifact' }], { result: 'pass_with_unknowns', failures: [] });
  add('outside_bounds', [{ path: at('transform/position/0'), value: 6 }], { result: 'fail', failures: [`bounds.overshoot:${subject}`, `support.gap:${subject}`] });
  cases.push(oversized(entity, scene.scene_id, at, catalog));
  return { split, ...base, cases };
}

/** Porta l'altezza oltre il massimo della classe, lasciando la base dov'è. */
function oversized(entity: Entity, sceneId: string, at: (field: string) => string, catalog: ClassCatalog): ConformanceCase {
  const { height_m, footprint_m } = catalog[entity.semantic_class]!;
  const { position, scale } = entity.transform;
  const height = round(height_m![1] * 1.3);
  const uniform = entity.mesh.primitive === 'sphere' || entity.mesh.primitive === 'capsule';
  const footprint = uniform ? height * (entity.mesh.primitive === 'capsule' ? 0.5 : 1) : Math.max(scale[0], scale[2]);
  const failures = [`scale.height:${entity.id}`];
  if (footprint > footprint_m![1]) failures.push(`scale.footprint:${entity.id}`);
  return {
    case_id: `${sceneId}_oversized`, alteration: 'oversized',
    patch: [
      { path: at('transform/scale'), value: uniform ? [height, height, height] : [scale[0], height, scale[2]] },
      { path: at('transform/position/1'), value: round(position[1] - scale[1] / 2 + height / 2) },
    ],
    expected: { result: 'fail', failures: failures.sort(), measured: height },
  };
}
