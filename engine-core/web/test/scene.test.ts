import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkScene } from '../src/scene.ts';
import type { Scene } from '../src/types.ts';
import { box, entity, floatingChair, room } from './helpers.ts';

const cases: [string, string, (scene: Scene) => void][] = [
  ['ID duplicato', '/entities/1/id', (s) => { s.entities[1]!.id = 'floor_01'; }],
  ['materiale inesistente', '/entities/1/material_id', (s) => { s.entities[1]!.material_id = 'mat_gold'; }],
  ['appoggio inesistente', '/entities/1/support/target_id', (s) => { s.entities[1]!.support = { type: 'surface', target_id: 'table_01' }; }],
  ['oggetto appoggiato a se stesso', '/entities/1/support/target_id', (s) => { s.entities[1]!.support = { type: 'surface', target_id: 'chair_01' }; }],
  ['quaternione non normalizzato', '/entities/1/transform/rotation', (s) => { s.entities[1]!.transform.rotation = [0, 0, 0, 0.5]; }],
  ['sfera con scala non uniforme', '/entities/1/transform/scale', (s) => { s.entities[1]!.mesh.primitive = 'sphere'; }],
  ['cilindro ellittico', '/entities/1/transform/scale', (s) => { s.entities[1]!.mesh.primitive = 'cylinder'; s.entities[1]!.transform.scale = [0.4, 1, 0.5]; }],
  ['piano con scala Y diversa da 1', '/entities/0/transform/scale', (s) => { s.entities[0]!.transform.scale = [6, 2, 6]; }],
  ['limiti invertiti', '/bounds', (s) => { s.bounds.min[0] = 9; }],
  ['camera con near oltre far', '/cameras/0', (s) => { s.cameras[0]!.near = 30; }],
  ['camera che guarda se stessa', '/cameras/0', (s) => { s.cameras[0]!.target = [...s.cameras[0]!.position]; }],
  ['nome di camera riservato', '/cameras/0/id', (s) => { s.cameras[0]!.id = 'std_top'; }],
];

test('la scena di riferimento è valida', () => {
  assert.deepEqual(checkScene(floatingChair()), []);
});

for (const [name, path, change] of cases) {
  test(`checkScene segnala: ${name}`, () => {
    const scene = floatingChair();
    change(scene);
    const errors = checkScene(scene);
    assert.ok(errors.some((error) => error.path === path), JSON.stringify(errors));
  });
}

test('checkScene segnala due oggetti che si reggono a vicenda', () => {
  const scene = room(
    box('crate_a', [1, 1, 1], [0, 0, 0], { support: { type: 'surface', target_id: 'crate_b' } }),
    box('crate_b', [1, 1, 1], [0, 1, 0], { support: { type: 'surface', target_id: 'crate_a' } }),
  );
  assert.ok(checkScene(scene).some((error) => error.message.includes('ciclo')));
});

test('checkScene riporta anche gli errori di forma, senza lanciare eccezioni', () => {
  const scene = floatingChair() as unknown as { entities: unknown };
  scene.entities = 'nessuna';
  assert.equal(checkScene(scene)[0]!.path, '/entities');
  assert.ok(checkScene(null).length > 0);
});

test('un quaternione valido può avere solo l’arrotondamento a 6 decimali', () => {
  const scene = floatingChair();
  entity(scene, 'chair_01').transform.rotation = [0, 0.707107, 0, 0.707107];
  assert.deepEqual(checkScene(scene), []);
});
