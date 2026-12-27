import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rotateWorld, rotateVector, sinCosDeg } from '../src/rotation.ts';

test('sinCosDeg è esatto sui multipli di 90 gradi', () => {
  assert.deepEqual([-270, -90, 0, 90, 180, 270, 360, 450].map(sinCosDeg), [
    [1, 0], [-1, 0], [0, 1], [1, 0], [0, -1], [-1, 0], [0, 1], [1, 0],
  ]);
});

test('sinCosDeg coincide con la libreria standard entro 1e-15', () => {
  for (let degrees = -360; degrees <= 360; degrees += 0.37) {
    const [sin, cos] = sinCosDeg(degrees);
    const radians = (degrees * Math.PI) / 180;
    assert.ok(Math.abs(sin - Math.sin(radians)) < 2e-15, `sin ${degrees}`);
    assert.ok(Math.abs(cos - Math.cos(radians)) < 2e-15, `cos ${degrees}`);
  }
});

test('ruotare di 90 gradi attorno a Y dà il quaternione noto', () => {
  assert.deepEqual(rotateWorld([0, 0, 0, 1], 'y', 90), [0, 0.707107, 0, 0.707107]);
});

test('+180 e -180 gradi sono la stessa rotazione', () => {
  assert.deepEqual(rotateWorld([0, 0, 0, 1], 'y', 180), [0, 1, 0, 0]);
  assert.deepEqual(rotateWorld([0, 0, 0, 1], 'y', -180), [0, 1, 0, 0]);
});

test('la rotazione avviene attorno agli assi del mondo, non a quelli dell’oggetto', () => {
  // Coricato attorno a Z, poi girato attorno a Y: la cima finisce lungo Z.
  const lying = rotateWorld([0, 0, 0, 1], 'z', -90);
  const turned = rotateWorld(lying, 'y', 90);
  const top = rotateVector(turned, [0, 1, 0]).map((value) => Math.round(value * 1e4) / 1e4 + 0);
  assert.deepEqual(top, [0, 0, -1]);
});

test('mille rotazioni successive non accumulano deriva', () => {
  let rotation: [number, number, number, number] = [0, 0, 0, 1];
  for (let step = 0; step < 1000; step++) rotation = rotateWorld(rotation, 'y', 36);
  assert.deepEqual(rotation, [0, 0, 0, 1]);
});
