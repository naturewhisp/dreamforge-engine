import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GazeLog } from '../../src/game/gaze_log.ts';

test('si annota dove si guarda quattro volte al secondo, e solo se è cambiato', () => {
  const log = new GazeLog(0.475);
  for (let tick = 1; tick <= 90; tick++) log.see(tick, tick < 40 ? 0 : 0.5, 0.475);
  assert.deepEqual(log.finish(), { tilt: 0.475, looks: [[15, 0, 0.48], [45, 0.5, 0.48]] });
});

test('girarsi piano si vede lo stesso, e un giro intero non pesa niente', () => {
  const log = new GazeLog(0.6);
  for (let tick = 1; tick <= 60; tick++) log.see(tick, Math.PI - 0.02 + tick * 0.001, 0.6 + tick * 0.002);
  const { looks } = log.finish();
  assert.equal(looks.length, 4);
  assert.ok(looks.every(([, yaw]) => yaw > -3.15 && yaw < 3.15), 'gli angoli restano tra -π e π');
  assert.ok(looks[3]![1] < -3, 'dopo mezzo giro si riparte dall’altra parte');
});
