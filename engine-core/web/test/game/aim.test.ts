import assert from 'node:assert/strict';
import { test } from 'node:test';
import { aimOf } from '../../src/game/aim.ts';
import type { Entity } from '../../src/types.ts';

const roof = (id: string, x: number, z: number, semantic_class = 'platform'): Entity => ({ id, semantic_class, mesh: { primitive: 'cube' }, transform: { position: [x, -1.5, z], rotation: [0, 0, 0, 1], scale: [5, 3, 5] }, material_id: 'm', body: 'static', support: { type: 'none' } }) as Entity;
const roofs = [roof('platform_00', 0, 0), roof('platform_01', 8, 0), roof('platform_02', 16, 8), roof('goal_01', 8, 0, 'goal')];
const heading = (degrees: number): [number, number, number] => [6 * Math.cos((degrees * Math.PI) / 180), 8, 6 * Math.sin((degrees * Math.PI) / 180)];

test('la mira è l’angolo tra dove si va e il centro del tetto più vicino a quella direzione', () => {
  assert.deepEqual(aimOf(roofs, 'platform_00', [2, 0, 0], heading(0)), { to: 'platform_01', degrees: 0 });
  assert.deepEqual(aimOf(roofs, 'platform_00', [2, 0, 0], heading(12)), { to: 'platform_01', degrees: 12 });
  assert.deepEqual(aimOf(roofs, 'platform_00', [2, 0, 0], heading(-9)), { to: 'platform_01', degrees: -9 });
});

test('si mira a un vicino, non a un tetto lontano che sta sulla stessa linea né al traguardo', () => {
  assert.equal(aimOf([...roofs, roof('platform_09', 80, 0)], 'platform_01', [10, 0, 2], heading(45))?.to, 'platform_02');
});

test('un salto da fermi, sul posto o verso il vuoto non ha una mira', () => {
  assert.equal(aimOf(roofs, 'platform_00', [0, 0, 0], [0, 8, 0]), null);
  assert.equal(aimOf(roofs, 'platform_00', [0, 0, 0], heading(180)), null);
});
