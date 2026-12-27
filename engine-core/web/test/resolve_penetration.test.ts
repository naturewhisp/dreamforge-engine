import assert from 'node:assert/strict';
import { test } from 'node:test';
import { stateHash } from '../src/canonical.ts';
import { applyDelta } from '../src/delta.ts';
import type { Entity, Scene } from '../src/types.ts';
import { verify } from '../src/verifier.ts';
import { box, entity, floatingChair, room } from './helpers.ts';

const separate = (scene: Scene, entity_id: string, other_id: string) => applyDelta(scene, {
  schema_version: '0.1', delta_id: 'delta_0001', scene_id: scene.scene_id, base_state_hash: stateHash(scene), extends_attempt_id: null,
  author: { role: 'architect', model_profile_id: 'mock', prompt_version_id: 'architect_001' }, intent: 'Separa',
  operations: [{ op: 'call_skill', skill_id: 'resolve_penetration', args: { entity_id, other_id } }],
});
const solved = (scene: Scene, entity_id: string, other_id: string): Scene => {
  const result = separate(scene, entity_id, other_id);
  assert.ok(result.ok, JSON.stringify(result));
  const failing = verify(result.scene, { reportId: 'ver_0001' }).checks.filter(({ status }) => status === 'fail');
  assert.deepEqual(failing, []);
  return result.scene;
};
const refused = (scene: Scene, entity_id: string, other_id: string): string => {
  const result = separate(scene, entity_id, other_id);
  assert.ok(!result.ok);
  assert.equal(result.error.code, 'skill_failed');
  return result.error.message;
};
const at = (scene: Scene, id: string) => entity(scene, id).transform.position;
const [A, B] = [box('box_a', [1, 1, 1], [0, 0, 0]), box('box_b', [1, 1, 1], [0.8, 0, 0.3])];

test('due scatole si separano per la via più breve, e si muove solo quella indicata', () => {
  const scene = solved(room(A, B), 'box_b', 'box_a');
  const [x, y, z] = at(scene, 'box_b');
  assert.ok(Math.abs(x - 1.001) < 1e-4 && y === 0.5 && Math.abs(z - 0.3) < 1e-4, `${[x, y, z]}`);
  assert.deepEqual(at(scene, 'box_a'), at(room(A, B), 'box_a'));
});

test('se la via più breve è occupata ne prende un’altra', () => {
  const wall = box('box_c', [1, 1, 2], [1.9, 0, 0]);
  const scene = solved(room(A, B, wall), 'box_b', 'box_a');
  assert.ok(at(scene, 'box_b')[2] > 1, 'passa di lato');
});

test('ciò che sta sopra si sposta insieme', () => {
  const vase = box('vase_01', [0.2, 0.3, 0.2], [0.9, 1, 0.3], { support: { type: 'surface', target_id: 'box_b' } });
  const scene = solved(room(A, B, vase), 'box_b', 'box_a');
  assert.ok(Math.abs(at(scene, 'vase_01')[0] - at(scene, 'box_b')[0] - 0.1) < 1e-5);
});

test('un oggetto affondato nel proprio appoggio risale fino a toccarlo', () => {
  const scene = solved(room(box('box_a', [1, 1, 1], [0, -0.2, 0])), 'box_a', 'floor_01');
  assert.ok(Math.abs(at(scene, 'box_a')[1] - 0.5) < 1e-5);
});

test('un oggetto rotondo e uno ruotato si separano lungo la direzione giusta', () => {
  const ball: Entity = { ...box('ball_01', [0.8, 0.8, 0.8], [0.6, 0, 0.6]), mesh: { primitive: 'sphere' } };
  const turned: Entity = { ...A, transform: { ...A.transform, rotation: [0, 0.382683, 0, 0.92388] } };
  const scene = solved(room(turned, ball), 'ball_01', 'box_a');
  const moved = Math.hypot(at(scene, 'ball_01')[0] - 0.6, at(scene, 'ball_01')[2] - 0.6);
  assert.ok(moved < 0.06, `spostamento minimo, trovato ${moved}`);
});

test('quando non si può, dice perché e non tocca nulla', () => {
  assert.match(refused(room(A, box('box_b', [1, 1, 1], [3, 0, 0])), 'box_b', 'box_a'), /non si compenetrano/);
  assert.match(refused(room(A), 'box_a', 'nothing'), /inesistente/);
  const sunk = box('vase_01', [0.2, 0.3, 0.2], [0, 0.9, 0], { support: { type: 'surface', target_id: 'box_a' } });
  assert.match(refused(room(A, sunk), 'box_a', 'vase_01'), /poggia su/);
  // Una buca grande quanto l'oggetto: da nessuna parte c'è posto.
  const walls = ([[1.05, 0], [-1.05, 0], [0, 1.05], [0, -1.05]] as const).map(([x, z], index) => box(`wall_${index}`, x === 0 ? [3, 1, 1] : [1, 1, 3.2], [x, 0, z * 1.0]));
  const small = box('box_b', [0.9, 0.5, 0.9], [0.05, 0, 0.05]);
  assert.match(refused(room(...walls, small, box('box_d', [0.3, 0.5, 0.3], [0.3, 0, 0.3])), 'box_d', 'box_b'), /posto/);
});

test('un lampadario attaccato al soffitto non si stacca per liberarsi', () => {
  const scene = floatingChair();
  const lamp: Entity = { ...box('lamp_01', [0.4, 0.4, 0.4], [0, 2.6, 0]), semantic_class: 'crate', support: { type: 'attached', target_id: 'beam_01' } };
  const beam: Entity = { ...box('beam_01', [4, 0.3, 0.6], [0, 3, 0]), support: { type: 'none' }, body: 'static' };
  const column: Entity = { ...box('column_01', [0.4, 3, 0.4], [0.3, 0, 0]), body: 'static' };
  scene.entities = [entity(scene, 'floor_01'), beam, column, lamp];
  const result = separate(scene, 'lamp_01', 'column_01');
  assert.ok(result.ok, JSON.stringify(result));
  const [x, y] = at(result.scene, 'lamp_01');
  assert.ok(x < -0.09 && Math.abs(y - 2.8) < 1e-6, `${[x, y]}`);
});
