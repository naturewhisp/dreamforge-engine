import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rayHit, visibleFraction } from '../src/visibility.ts';
import { validateContract } from '../src/schema.ts';
import type { Camera, Entity, Vec3 } from '../src/types.ts';
import { verify } from '../src/verifier.ts';
import { box, entity, room } from './helpers.ts';

const camera = (position: Vec3, target: Vec3, over: Partial<Camera> = {}): Camera => ({ id: 'cam_test', position, target, fov_y_deg: 60, near: 0.1, far: 50, ...over });
const FRONT = camera([0, 1, 6], [0, 1, 0]);
const shape = (primitive: Entity['mesh']['primitive'], position: Vec3, scale: Vec3, rotation: Entity['transform']['rotation'] = [0, 0, 0, 1]): Entity => ({ ...box('thing_01', [1, 1, 1], [0, 0, 0]), mesh: { primitive }, transform: { position, rotation, scale } });
const near = (actual: number, expected: number, tolerance: number) => assert.ok(Math.abs(actual - expected) <= tolerance, `atteso ${expected}, ottenuto ${actual}`);
const hit = (thing: Entity, from: Vec3, direction: Vec3) => rayHit(thing, from, direction);

test('i raggi colpiscono ogni primitiva alla distanza giusta', () => {
  near(hit(shape('cube', [0, 0, 0], [2, 2, 2]), [0, 0, 5], [0, 0, -1])!, 4, 1e-9);
  near(hit(shape('sphere', [0, 0, 0], [2, 2, 2]), [0, 0.6, 5], [0, 0, -1])!, 4.2, 1e-9);
  near(hit(shape('cylinder', [0, 0, 0], [2, 3, 2]), [0.6, 1.4, 5], [0, 0, -1])!, 4.2, 1e-9);
  near(hit(shape('cylinder', [0, 0, 0], [2, 3, 2]), [0.5, 9, 0.5], [0, -1, 0])!, 7.5, 1e-9);
  near(hit(shape('capsule', [0, 0, 0], [2, 2, 2]), [0, 5, 0], [0, -1, 0])!, 4, 1e-9);
  near(hit(shape('capsule', [0, 0, 0], [2, 2, 2]), [0.3, 0.2, 5], [0, 0, -1])!, 4.6, 1e-9);
  assert.equal(hit(shape('cylinder', [0, 0, 0], [2, 3, 2]), [0.9, 9, 0.9], [0, -1, 0]), null);
  assert.equal(hit(shape('cube', [0, 0, 0], [2, 2, 2]), [0, 0, 5], [0, 0, 1]), null);
  // Ruotato di 90 gradi attorno a Z il cilindro è sdraiato: dall'alto è alto quanto il raggio.
  near(hit(shape('cylinder', [0, 0, 0], [2, 6, 2], [0, 0, Math.SQRT1_2, Math.SQRT1_2]), [2.5, 9, 0], [0, -1, 0])!, 8, 1e-9);
});

test('un piano si vede solo dal lato della normale', () => {
  const floor = shape('plane', [0, 0, 0], [4, 1, 4]);
  near(hit(floor, [1, 3, 1], [0, -1, 0])!, 3, 1e-9);
  assert.equal(hit(floor, [1, -3, 1], [0, 1, 0]), null);
  assert.equal(hit(floor, [3, 3, 1], [0, -1, 0]), null);
});

test('un oggetto libero si vede tutto, uno coperto a metà per metà, uno dietro un muro per niente', () => {
  const target = box('box_a', [1, 1, 1], [0, 0.5, 0], { support: { type: 'none' } });
  const cover = (x: number) => box('box_b', [2, 3, 0.1], [x, 0, 1.5], { support: { type: 'none' } });
  assert.equal(visibleFraction(room(target).entities, 'box_a', FRONT), 1);
  near(visibleFraction(room(target, cover(1)).entities, 'box_a', FRONT), 0.5, 0.03);
  assert.equal(visibleFraction(room(target, cover(0)).entities, 'box_a', FRONT), 0);
});

test('conta anche ciò che esce dall’inquadratura, sta dietro la camera o troppo lontano', () => {
  const target = box('box_a', [2, 2, 2], [0, 0, 0], { support: { type: 'none' } });
  // Il centro dell'oggetto cade esattamente sul bordo destro dell'immagine.
  near(visibleFraction([target], 'box_a', camera([0, 1, 20], [-20 * Math.tan(Math.PI / 6), 1, 0])), 0.5, 0.06);
  assert.equal(visibleFraction([target], 'box_a', camera([0, 1, 6], [0, 1, 12])), 0);
  assert.equal(visibleFraction([target], 'box_a', camera([0, 1, 6], [0, 1, 0], { far: 3 })), 0);
});

test('la camera può stare dentro la sfera che contiene l’oggetto', () => {
  const plate = box('box_a', [8, 0.2, 8], [0, 0, 0], { support: { type: 'none' } });
  const fraction = visibleFraction([plate], 'box_a', camera([0, 1, 0.01], [0, 0, 0], { fov_y_deg: 90 }));
  assert.ok(fraction > 0.2 && fraction < 0.7, String(fraction));
});

test('il verificatore controlla solo gli oggetti richiesti, e il rapporto rispetta il contratto', () => {
  const scene = room(box('box_a', [1, 1, 1], [0, 0, -1]), box('box_b', [1.8, 1.2, 0.4], [0, 0, 1]));
  scene.cameras = [camera([0, 1, 6], [0, 1, 0], { id: 'cam_main' })];
  const checks = (visible: NonNullable<Parameters<typeof verify>[1]['visible']>) => {
    const report = verify(scene, { reportId: 'ver_0001', visible });
    assert.deepEqual(validateContract('verification_report', report), []);
    return { result: report.result, found: report.checks.filter(({ check }) => check === 'visibility') };
  };
  assert.deepEqual(checks([]).found, []);
  const { result, found } = checks([{ entity_id: 'box_a' }, { entity_id: 'box_b' }]);
  assert.equal(result, 'fail');
  assert.deepEqual(found.map(({ entity_ids, status, measured }) => [entity_ids[0], status, measured]), [['box_a', 'fail', 0], ['box_b', 'pass', 1]]);
  assert.equal(checks([{ entity_id: 'box_a', min: 0 }]).result, 'pass');
  assert.match(checks([{ entity_id: 'box_x' }]).found[0]!.detail!, /non c’è/);
  assert.match(checks([{ entity_id: 'box_a', camera_id: 'cam_x' }]).found[0]!.detail!, /cam_x/);
});

test('un oggetto già nascosto nella base non blocca, uno nascosto dalla modifica sì', () => {
  const hidden = room(box('box_a', [1, 1, 1], [0, 0, -1]), box('box_b', [1.8, 1.2, 0.4], [0, 0, 1]));
  hidden.cameras = [camera([0, 1, 6], [0, 1, 0], { id: 'cam_main' })];
  const open = structuredClone(hidden);
  entity(open, 'box_b').transform.position[0] = 3;
  const origin = (scene: typeof hidden, base: typeof hidden) => verify(scene, { reportId: 'ver_0001', base, visible: [{ entity_id: 'box_a' }] }).checks.find(({ check }) => check === 'visibility')!.origin;
  assert.deepEqual([origin(hidden, hidden), origin(hidden, open)], ['inherited', 'new']);
});
