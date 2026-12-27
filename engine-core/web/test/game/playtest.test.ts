import assert from 'node:assert/strict';
import { test } from 'node:test';
import { playtest } from '../../src/game/playtest.ts';
import { GameSimulation } from '../../src/game/simulation.ts';
import type { Level } from '../../src/game/types.ts';
import type { Vec3 } from '../../src/types.ts';
import { block, exampleLevel, levelWith } from './helpers.ts';

/** Due blocchi lunghi 4 m separati da un vuoto, con il secondo più in alto di `rise`. */
const gap = (width: number, rise = 0): Level =>
  levelWith([block('platform_00', [0, -0.5, 0], [4, 1, 4]), block('platform_01', [4 + width, rise - 0.5, 0], [4, 1, 4])], { goalAt: [5 + width, 0] });

const rate = (level: Level): number => {
  const { edges } = playtest(level);
  return edges[0]!.success_rate;
};

test('il livello di esempio si può finire, e la registrazione lo dimostra', () => {
  const level = exampleLevel();
  const report = playtest(level);
  assert.ok(report.completable, report.reason);
  assert.deepEqual(report.path, ['platform_00', 'platform_01', 'platform_02']);
  const replay = new GameSimulation(level);
  for (const input of report.tape) replay.step(input);
  assert.deepEqual([replay.state.status, replay.state.deaths], ['completed', 0]);
});

test('un salto troppo lungo o troppo alto rende il livello impossibile, e il motivo lo dice', () => {
  for (const level of [gap(9), gap(2, 3)]) {
    const report = playtest(level);
    assert.equal(report.completable, false);
    assert.match(report.reason!, /platform_01/);
    assert.deepEqual(report.tape, []);
  }
});

test('la difficoltà cresce con la larghezza del vuoto', () => {
  const rates = [1, 3, 4.6].map((width) => rate(gap(width)));
  assert.ok(rates[0]! > 0.9, `facile: ${rates}`);
  assert.ok(rates[1]! > rates[2]!, `crescente: ${rates}`);
  assert.ok(rates[2]! < 0.75, `difficile: ${rates}`);
});

test('un vuoto con un gradino in salita è più difficile dello stesso in piano', () => {
  assert.ok(rate(gap(3.2, 1)) < rate(gap(3.2, 0)));
});

test('i pericoli si saltano, se c’è spazio', () => {
  const level = levelWith([block('platform_00', [0, -0.5, 0], [4, 1, 4]), block('platform_01', [9, -0.5, 0], [10, 1, 3])], { goalAt: [13, 0], hazards: [[8, 0]] });
  assert.ok(playtest(level).completable);
});

test('si può attraversare un vuoto largo con una piattaforma mobile', () => {
  const level = levelWith([block('platform_00', [0, -0.5, 0], [4, 1, 4]), block('platform_01', [4.5, -0.5, 0], [2.5, 1, 2.5]), block('platform_02', [16, -0.5, 0], [4, 1, 4])], {
    goalAt: [16, 0], movers: [{ entity_id: 'platform_01', offset: [6.5, 0, 0], period_s: 6, phase: 0 }],
  });
  const report = playtest(level);
  assert.ok(report.completable, report.reason);
  assert.deepEqual(report.edges.map(({ mechanic }) => mechanic), ['mover', 'mover']);
});

test('distingue le monete sul percorso, quelle di lato e quelle irraggiungibili', () => {
  const side = block('platform_09', [6, -0.5, 6], [3, 1, 3]);
  const coins: Vec3[] = [[3, 1.8, 0], [6, 0.8, 6], [6, 9, 0]];
  const level = levelWith([block('platform_00', [0, -0.5, 0], [4, 1, 4]), block('platform_01', [6, -0.5, 0], [4, 1, 4]), block('platform_02', [12, -0.5, 0], [4, 1, 4]), side], { goalAt: [12, 0], coins });
  assert.deepEqual(playtest(level).collectibles, [
    { id: 'coin_0', reachable: true, on_path: true },
    { id: 'coin_1', reachable: true, on_path: false },
    { id: 'coin_2', reachable: false, on_path: false },
  ]);
});

test('la stessa prova dà sempre lo stesso rapporto', () => {
  assert.deepEqual(playtest(exampleLevel()), playtest(exampleLevel()));
});
