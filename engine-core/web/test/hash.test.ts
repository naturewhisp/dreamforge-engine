import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { stateHash } from '../src/canonical.ts';
import { quantize } from '../src/numbers.ts';
import { entity, floatingChair } from './helpers.ts';

const docs = readFileSync(new URL('../../../docs/04_contratti_dati.md', import.meta.url), 'utf8');

test('quantize arrotonda a 6 decimali e normalizza lo zero negativo', () => {
  assert.deepEqual([0.1 + 0.2, 1.0000005, -0.35, 1 / 3].map(quantize), [0.3, 1.000001, -0.35, 0.333333]);
  assert.ok(Object.is(quantize(-0), 0));
  assert.ok(Object.is(quantize(-1e-9), 0));
});

test('la scena di riferimento ha l’hash noto, riportato nella documentazione', () => {
  const hash = stateHash(floatingChair());
  assert.equal(hash, 'sha256:b1867d2ae3d4c2ce06f159e34744ea694428d0a34e21f0aa55b59ad8ac33794a');
  assert.ok(docs.includes(hash));
});

test('l’hash non dipende dall’ordine di oggetti e campi, né da scene_id', () => {
  const scene = floatingChair();
  const reordered = Object.fromEntries(Object.entries(scene).reverse()) as unknown as typeof scene;
  reordered.entities = [...scene.entities].reverse();
  reordered.materials = [...scene.materials].reverse();
  reordered.scene_id = 'altra_scena';
  assert.equal(stateHash(reordered), stateHash(scene));
});

test('l’hash non dipende dal segno del quaternione', () => {
  const [a, b] = [floatingChair(), floatingChair()];
  entity(a, 'chair_01').transform.rotation = [0, 1, 0, 0];
  entity(b, 'chair_01').transform.rotation = [-0, -1, -0, 0];
  assert.equal(stateHash(a), stateHash(b));
});

test('l’hash cambia per ogni parte dello stato', () => {
  const original = stateHash(floatingChair());
  const changes: ((scene: ReturnType<typeof floatingChair>) => void)[] = [
    (scene) => { scene.seed = 43; },
    (scene) => { scene.bounds.max[1] = 6; },
    (scene) => { scene.environment.ambient_intensity = 0.31; },
    (scene) => { scene.materials[0]!.roughness = 0.8; },
    (scene) => { entity(scene, 'chair_01').support = { type: 'none' }; },
    (scene) => { scene.lights[0]!.intensity = 3; },
    (scene) => { scene.cameras[0]!.fov_y_deg = 50; },
  ];
  const hashes = changes.map((change) => {
    const scene = floatingChair();
    change(scene);
    return stateHash(scene);
  });
  assert.equal(new Set([original, ...hashes]).size, changes.length + 1);
});
