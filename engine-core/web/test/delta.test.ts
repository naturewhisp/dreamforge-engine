import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyDelta, type ApplyResult } from '../src/delta.ts';
import { stateHash } from '../src/canonical.ts';
import type { Operation, Scene, SceneDelta } from '../src/types.ts';
import { box, entity, floatingChair, room } from './helpers.ts';

const delta = (scene: Scene, operations: Operation[], over: Partial<SceneDelta> = {}): SceneDelta => ({
  schema_version: '0.1',
  delta_id: 'delta_0001',
  scene_id: scene.scene_id,
  base_state_hash: stateHash(scene),
  extends_attempt_id: null,
  author: { role: 'architect', model_profile_id: 'mock', prompt_version_id: 'architect_001' },
  intent: 'prova',
  operations,
  ...over,
});

const LOWER: Operation = { op: 'translate', entity_id: 'chair_01', axis: 'y', value: -0.35 };

function succeed(result: ApplyResult): Extract<ApplyResult, { ok: true }> {
  assert.ok(result.ok, JSON.stringify(result));
  return result;
}

function failure(result: ApplyResult) {
  assert.ok(!result.ok, 'il delta doveva essere respinto');
  return result.error;
}

test('il delta della documentazione porta allo stato noto', () => {
  const scene = floatingChair();
  const result = succeed(applyDelta(scene, delta(scene, [LOWER])));
  assert.equal(result.state_hash, 'sha256:206065beaf3fcd676fc977e91db99fe861d1c1428bc2846b77f399e8ed127f6e');
  assert.equal(entity(result.scene, 'chair_01').transform.position[1], 0.45);
});

test('lo stesso delta sulla stessa base dà lo stesso hash e non tocca la base', () => {
  const scene = floatingChair();
  const before = structuredClone(scene);
  const [first, second] = [applyDelta(scene, delta(scene, [LOWER])), applyDelta(scene, delta(scene, [LOWER]))];
  assert.equal(succeed(first).state_hash, succeed(second).state_hash);
  assert.deepEqual(scene, before);
});

test('una base superata è respinta', () => {
  const scene = floatingChair();
  const old = delta(scene, [LOWER]);
  const current = succeed(applyDelta(scene, old)).scene;
  assert.equal(failure(applyDelta(current, old)).code, 'stale_base');
});

test('un delta per un’altra scena è respinto', () => {
  const scene = floatingChair();
  assert.equal(failure(applyDelta(scene, delta(scene, [LOWER], { scene_id: 'scene_999' }))).code, 'wrong_scene');
});

test('un delta malformato è respinto senza eccezioni', () => {
  const scene = floatingChair();
  assert.equal(failure(applyDelta(scene, { operations: 'sposta la sedia' })).code, 'invalid_schema');
  assert.equal(failure(applyDelta(scene, null)).code, 'invalid_schema');
});

test('se un’operazione fallisce non se ne applica nessuna, e si sa quale', () => {
  const scene = floatingChair();
  const error = failure(applyDelta(scene, delta(scene, [LOWER, { op: 'remove_entity', entity_id: 'table_01' }])));
  assert.deepEqual([error.code, error.operation_index], ['unknown_entity', 1]);
  assert.equal(entity(scene, 'chair_01').transform.position[1], 0.8);
});

const rejected: [string, string, Operation][] = [
  ['aggiungere un ID già usato', 'duplicate_id', { op: 'add_entity', entity: box('chair_01', [1, 1, 1], [2, 0, 0]) }],
  ['rimuovere un oggetto che ne regge altri', 'in_use', { op: 'remove_entity', entity_id: 'floor_01' }],
  ['usare un materiale inesistente', 'invalid_result', { op: 'set_material', entity_id: 'chair_01', material_id: 'mat_gold' }],
  ['modificare una luce inesistente', 'unknown_id', { op: 'set_light', light: { id: 'moon', type: 'point', position: [0, 1, 0], color: [1, 1, 1], intensity: 1 } }],
  ['deformare una scena valida', 'invalid_result', { op: 'set_scale', entity_id: 'floor_01', value: [6, 2, 6] }],
  ['appoggiare a un oggetto inesistente', 'invalid_result', { op: 'set_support', entity_id: 'chair_01', support: { type: 'surface', target_id: 'cloud' } }],
];
for (const [name, code, operation] of rejected) {
  test(`è respinto: ${name}`, () => {
    const scene = floatingChair();
    assert.equal(failure(applyDelta(scene, delta(scene, [operation]))).code, code);
  });
}

test('ogni operazione semplice ha l’effetto descritto', () => {
  const scene = floatingChair();
  const { scene: after } = succeed(applyDelta(scene, delta(scene, [
    { op: 'add_material', material: { id: 'mat_red', base_color: [0.8, 0.1, 0.1], roughness: 0.5, metallic: 0 } },
    { op: 'add_entity', entity: box('crate_01', [1, 1, 1], [2, 0, 0]) },
    { op: 'set_position', entity_id: 'crate_01', value: [2, 0.5, 1] },
    { op: 'rotate', entity_id: 'crate_01', axis: 'y', value: 90 },
    { op: 'set_scale', entity_id: 'crate_01', value: [0.5, 1, 2] },
    { op: 'set_material', entity_id: 'crate_01', material_id: 'mat_red' },
    { op: 'set_support', entity_id: 'crate_01', support: { type: 'none' } },
    { op: 'add_light', light: { id: 'fill', type: 'point', position: [0, 2, 0], color: [1, 1, 1], intensity: 1 } },
    { op: 'set_light', light: { id: 'sun_01', type: 'directional', direction: [0, -1, 0], color: [1, 1, 1], intensity: 9 } },
    { op: 'add_camera', camera: { id: 'cam_side', position: [4, 1, 0], target: [0, 0, 0], fov_y_deg: 40, near: 0.1, far: 20 } },
    { op: 'set_camera', camera: { id: 'cam_main', position: [1, 1, 1], target: [0, 0, 0], fov_y_deg: 30, near: 0.1, far: 20 } },
    { op: 'remove_entity', entity_id: 'chair_01' },
  ])));
  assert.deepEqual(entity(after, 'crate_01'), {
    ...box('crate_01', [1, 1, 1], [2, 0, 0]),
    transform: { position: [2, 0.5, 1], rotation: [0, 0.707107, 0, 0.707107], scale: [0.5, 1, 2] },
    material_id: 'mat_red',
    support: { type: 'none' },
  });
  assert.deepEqual(after.entities.map(({ id }) => id), ['floor_01', 'crate_01']);
  assert.deepEqual(after.lights.map(({ id, intensity }) => [id, intensity]), [['sun_01', 9], ['fill', 1]]);
  assert.deepEqual(after.cameras.map(({ id, fov_y_deg }) => [id, fov_y_deg]), [['cam_main', 30], ['cam_side', 40]]);
});

test('place_on_surface appoggia l’oggetto e aggiorna l’appoggio dichiarato', () => {
  const scene = room(box('table_01', [1.2, 0.75, 0.8], [1, 0, 0]), box('cup_01', [0.1, 0.1, 0.1], [-2, 1.9, 0]));
  const result = succeed(applyDelta(scene, delta(scene, [
    { op: 'call_skill', skill_id: 'place_on_surface', args: { entity_id: 'cup_01', surface_id: 'table_01', x: 1.2, z: 0.1 } },
  ])));
  const cup = entity(result.scene, 'cup_01');
  assert.deepEqual(cup.support, { type: 'surface', target_id: 'table_01' });
  assert.deepEqual([cup.transform.position[0], cup.transform.position[2]], [1.2, 0.1]);
  assert.ok(Math.abs(cup.transform.position[1] - 0.8) < 1e-4, String(cup.transform.position[1]));
});

test('una skill si espande in operazioni semplici che da sole riproducono lo stato', () => {
  const scene = floatingChair();
  const result = succeed(applyDelta(scene, delta(scene, [
    { op: 'call_skill', skill_id: 'place_on_surface', args: { entity_id: 'chair_01', surface_id: 'floor_01' } },
  ])));
  assert.ok(result.expanded_operations.every(({ op }) => (op as string) !== 'call_skill'));
  assert.equal(succeed(applyDelta(scene, delta(scene, result.expanded_operations))).state_hash, result.state_hash);
});

test('place_on_surface fallisce fuori dalla superficie', () => {
  const scene = floatingChair();
  const error = failure(applyDelta(scene, delta(scene, [
    { op: 'call_skill', skill_id: 'place_on_surface', args: { entity_id: 'chair_01', surface_id: 'floor_01', x: 4 } },
  ])));
  assert.equal(error.code, 'skill_failed');
});

test('un delta correttivo riparte dalla base e include il tentativo precedente', () => {
  const scene = floatingChair();
  const first: Operation[] = [{ op: 'translate', entity_id: 'chair_01', axis: 'y', value: -0.3 }];
  const fix = delta(scene, [{ op: 'translate', entity_id: 'chair_01', axis: 'y', value: -0.05 }], { extends_attempt_id: 'attempt_0001' });
  const previous = succeed(applyDelta(scene, delta(scene, first))).expanded_operations;
  const result = succeed(applyDelta(scene, fix, { previousOperations: previous }));
  assert.equal(entity(result.scene, 'chair_01').transform.position[1], 0.45);
  assert.equal(result.expanded_operations.length, 2);
});

test('un delta correttivo senza il tentativo a cui si riferisce è respinto, e viceversa', () => {
  const scene = floatingChair();
  assert.equal(failure(applyDelta(scene, delta(scene, [LOWER], { extends_attempt_id: 'attempt_0001' }))).code, 'previous_attempt_mismatch');
  assert.equal(failure(applyDelta(scene, delta(scene, [LOWER]), { previousOperations: [LOWER] as never })).code, 'previous_attempt_mismatch');
});

test('lo stato salvato è già quantizzato', () => {
  const scene = floatingChair();
  const { scene: after } = succeed(applyDelta(scene, delta(scene, [{ op: 'translate', entity_id: 'chair_01', axis: 'x', value: 1 / 3 }])));
  assert.equal(entity(after, 'chair_01').transform.position[0], 0.333333);
});
