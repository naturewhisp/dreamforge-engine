import assert from 'node:assert/strict';
import { test } from 'node:test';
import { boundingBox, separation, verticalGap } from '../src/geometry.ts';
import { rotateVector, rotateWorld } from '../src/rotation.ts';
import type { Entity, Primitive, Quaternion, Vec3 } from '../src/types.ts';
import { box, entity, room } from './helpers.ts';

const floor = () => entity(room(), 'floor_01');
const near = (actual: number, expected: number, tolerance: number, label = '') =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${label} atteso ${expected}, ottenuto ${actual}`);

function shape(primitive: Primitive, scale: Vec3, position: Vec3, rotation: Quaternion = [0, 0, 0, 1]): Entity {
  return box('shape', [1, 1, 1], [0, 0, 0], { mesh: { primitive }, transform: { position, rotation, scale } });
}

/** Precisione richiesta: un quinto della tolleranza del verificatore. */
const MILLIMETRE = 1e-3;

/** Generatore ripetibile, per non dipendere da Math.random. */
function random(seed: number): () => number {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

test('verticalGap misura la distanza da ciò che sta sotto', () => {
  near(verticalGap(box('a', [0.45, 0.9, 0.45], [0, 0.35, 0]), floor())!.distance, 0.35, 1e-5);
});

test('verticalGap è nullo se il bersaglio non sta sotto l’oggetto', () => {
  assert.equal(verticalGap(box('a', [1, 1, 1], [8, 1, 0]), floor()), null);
});

test('un contatto laterale non viene dall’alto', () => {
  const table = box('table', [1, 1, 1], [0, 0, 0]);
  const beside = box('chair', [1, 1, 1], [1, 0, 0]);
  assert.equal(verticalGap(beside, table)?.fromAbove ?? false, false);
});

test('ogni primitiva appoggiata ha distanza quasi nulla', () => {
  const resting: Entity[] = [
    shape('cube', [0.4, 0.8, 0.4], [1, 0.4, 1]),
    shape('sphere', [0.6, 0.6, 0.6], [1, 0.3, 1]),
    shape('cylinder', [0.2, 1, 0.2], [1, 0.5, 1]),
    shape('capsule', [1.2, 1.2, 1.2], [1, 0.6, 1]),
    shape('cylinder', [0.2, 1, 0.2], [1, 0.1, 1], rotateWorld([0, 0, 0, 1], 'z', 90)),
  ];
  for (const item of resting) {
    const gap = verticalGap(item, floor())!;
    assert.ok(gap.fromAbove);
    near(gap.distance, 0, 1e-3, item.mesh.primitive);
    near(separation(item, floor(), 0.01)!, 0, 1e-3, item.mesh.primitive);
  }
});

test('un oggetto che attraversa un piano risulta compenetrato', () => {
  near(separation(box('a', [1, 1, 1], [0, -0.2, 0]), floor(), 0)!, -0.2, 1e-5);
});

test('la normale del piano può essere rivolta verso il basso, come in un soffitto', () => {
  const ceiling = shape('plane', [6, 1, 6], [0, 3, 0], [1, 0, 0, 0]);
  near(separation(box('lamp', [0.4, 0.5, 0.4], [0, 2.5, 0]), ceiling, 0.01)!, 0, 1e-5);
  near(separation(box('lamp', [0.4, 0.5, 0.4], [0, 2.6, 0]), ceiling, 0.01)!, -0.1, 1e-5);
});

test('20000 coppie di scatole coincidono con la formula analitica', () => {
  const next = random(7);
  const size = (): Vec3 => [0.1 + next(), 0.1 + next(), 0.1 + next()];
  for (let round = 0; round < 20000; round++) {
    const [a, b] = [size(), size()];
    const position: Vec3 = [next() * 2 - 1, next() * 2 - 1, next() * 2 - 1];
    const first = shape('cube', a, position);
    const second = shape('cube', b, [0, 0, 0]);
    const overlap = position.map((value, axis) => (a[axis]! + b[axis]!) / 2 - Math.abs(value));
    const measured = separation(first, second, 0);
    if (Math.min(...overlap) > 1e-5) near(measured!, -Math.min(...overlap), 1e-5, `compenetrazione ${round}`);
    else if (Math.min(...overlap) < -1e-5) assert.ok(measured === null || measured > 0, `compenetrazione inventata ${round}`);

    const above = shape('cube', a, [position[0], position[1] + 3, position[2]]);
    const gap = verticalGap(above, second);
    if (overlap[0]! > MILLIMETRE && overlap[2]! > MILLIMETRE) near(gap!.distance, position[1] + 3 - (a[1] + b[1]) / 2, 1e-5, `distanza ${round}`);
    else if (overlap[0]! < -MILLIMETRE || overlap[2]! < -MILLIMETRE) assert.equal(gap, null, `falso appoggio ${round}`);
  }
});

test('1000 scatole ruotate a caso: distanza dal pavimento uguale a quella del vertice più basso', () => {
  const next = random(11);
  for (let round = 0; round < 1000; round++) {
    const scale: Vec3 = [0.1 + next(), 0.1 + next(), 0.1 + next()];
    let rotation: Quaternion = [0, 0, 0, 1];
    for (const axis of ['x', 'y', 'z'] as const) rotation = rotateWorld(rotation, axis, next() * 360 - 180);
    const corners = [-1, 1].flatMap((x) => [-1, 1].flatMap((y) => [-1, 1].map((z): Vec3 => [(x * scale[0]) / 2, (y * scale[1]) / 2, (z * scale[2]) / 2])));
    const lowest = Math.min(...corners.map((corner) => rotateVector(rotation, corner)[1]));
    const item = shape('cube', scale, [0, 2, 0], rotation);
    near(verticalGap(item, floor())!.distance, 2 + lowest, MILLIMETRE, `giro ${round}`);
    near(boundingBox(item).min[1], 2 + lowest, 1e-9, `ingombro ${round}`);
  }
});

test('boundingBox di un cilindro inclinato e di una capsula coricata', () => {
  const tilted = boundingBox(shape('cylinder', [0.2, 1, 0.2], [0, 0, 0], rotateWorld([0, 0, 0, 1], 'z', 45)));
  near(tilted.max[0], 0.5 * Math.SQRT1_2 + 0.1 * Math.SQRT1_2, 1e-5);
  near(tilted.max[2], 0.1, 1e-6);
  const lying = boundingBox(shape('capsule', [1, 1, 1], [0, 0, 0], rotateWorld([0, 0, 0, 1], 'z', 90)));
  near(lying.max[0], 0.5, 1e-5);
  near(lying.max[1], 0.25, 1e-5);
});

const heightOf = (primitive: Primitive, scale: Vec3): number => scale[primitive === 'sphere' ? 0 : 1];

for (const primitive of ['cube', 'cylinder', 'sphere', 'capsule'] as const) {
  test(`${primitive}: 20000 oggetti appoggiati a caso risultano tutti appoggiati`, () => {
    const next = random(3);
    for (let round = 0; round < 20000; round++) {
      const [width, height] = [0.05 + next() * 1.5, 0.05 + next() * 2.5];
      const scale: Vec3 = primitive === 'cube' ? [width, height, 0.05 + next()] : primitive === 'cylinder' ? [width, height, width] : [width, width, width];
      const top = 0.05 + next();
      const [sizeX, sizeZ] = [0.5 + next() * 2, 0.5 + next() * 2];
      const table = shape('cube', [sizeX, top, sizeZ], [0, top / 2, 0]);
      const item = shape(primitive, scale, [(next() - 0.5) * sizeX * 0.8, top + heightOf(primitive, scale) / 2, (next() - 0.5) * sizeZ * 0.8]);
      const gap = verticalGap(item, table);
      assert.ok(gap?.fromAbove && gap.distance <= MILLIMETRE, `giro ${round}: ${JSON.stringify(gap)}`);
    }
  });

  test(`${primitive}: 5000 oggetti che toccano il tavolo di lato non risultano appoggiati`, () => {
    const next = random(5);
    for (let round = 0; round < 5000; round++) {
      const width = 0.1 + next();
      const scale: Vec3 = primitive === 'cube' || primitive === 'cylinder' ? [width, 0.1 + next(), width] : [width, width, width];
      const reach = (primitive === 'capsule' ? 0.5 : 1) * width;
      const table = shape('cube', [1, 0.8, 1], [0, 0.4, 0]);
      const beside = shape(primitive, scale, [0.5 + reach / 2, 0.2 + next() * 0.4, (next() - 0.5) * 0.8]);
      assert.equal(verticalGap(beside, table)?.fromAbove ?? false, false, `giro ${round}`);
    }
  });
}

const surfaces: [string, () => Entity][] = [
  ['pavimento grande', () => shape('plane', [8, 1, 8], [0, 0, 0])],
  ['cima di un cilindro', () => shape('cylinder', [0.4, 1, 0.4], [0, -0.5, 0])],
  ['cima di un cubo', () => shape('cube', [0.4, 1, 0.4], [0, -0.5, 0])],
];
for (const [name, surface] of surfaces) {
  for (const primitive of ['cube', 'cylinder', 'sphere', 'capsule'] as const) {
    test(`${primitive} su ${name}: scarti di pochi millimetri misurati entro 0,2 mm`, () => {
      const next = random(9);
      const target = surface();
      for (let round = 0; round < 10000; round++) {
        const [width, height] = [0.15 + next() * 0.35, 0.1 + next() * 0.7];
        const scale: Vec3 = primitive === 'cube' || primitive === 'cylinder' ? [width, height, width] : [width, width, width];
        const offset = (next() - 0.5) * 0.04;
        const spread = name === 'pavimento grande' ? 2 : 0.04;
        const item = shape(primitive, scale, [(next() - 0.5) * spread, scale[1] / 2 + offset, (next() - 0.5) * spread], rotateWorld([0, 0, 0, 1], 'y', next() * 360));
        const gap = verticalGap(item, target);
        assert.ok(gap?.fromAbove, `giro ${round}, scarto ${offset}: ${JSON.stringify(gap)}`);
        near(gap.distance, Math.max(0, offset), 2e-4, `distanza, giro ${round}`);
        near(separation(item, target, 1)!, offset, 2e-4, `separazione, giro ${round}`);
      }
    });
  }
}
