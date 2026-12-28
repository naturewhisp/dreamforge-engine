import assert from 'node:assert/strict';
import { test } from 'node:test';
import { playtest, tour, type Tour } from '../../src/game/playtest.ts';
import { GameSimulation } from '../../src/game/simulation.ts';
import type { Level, Mover } from '../../src/game/types.ts';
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

// Vicoli ciechi: superfici da cui non si arriva più al traguardo.

const road = () => [block('platform_00', [0, -0.5, 0], [4, 1, 4]), block('platform_01', [6, -0.5, 0], [4, 1, 4]), block('platform_02', [12, -0.5, 0], [4, 1, 4])];
const deadEnds = (extra: Parameters<typeof levelWith>[0], movers: Mover[] = []) => {
  const report = playtest(levelWith([...road(), ...extra], { goalAt: [12, 0], movers }));
  assert.ok(report.completable, report.reason);
  return report.dead_ends;
};

test('una fossa da cui non si risale è un vicolo cieco', () => {
  assert.deepEqual(deadEnds([block('pit_01', [6, -4, 6], [4, 1, 4])]), ['pit_01']);
});

test('una terrazza da cui si torna indietro non è un vicolo cieco', () => {
  assert.deepEqual(deadEnds([block('ledge_01', [6, -1, 6], [4, 1, 4])]), []);
});

test('una fossa con i gradini per risalire non è un vicolo cieco', () => {
  assert.deepEqual(deadEnds([block('pit_01', [6, -4, 6], [4, 1, 4]), block('stair_01', [11, -2.8, 6], [3, 1, 3]), block('stair_02', [12, -1.6, 4.4], [2, 1, 1])]), []);
});

test('una fossa con un ascensore non è un vicolo cieco', () => {
  const lift: Mover = { entity_id: 'lift_01', offset: [0, 3.4, 0], period_s: 6, phase: 0 };
  assert.deepEqual(deadEnds([block('pit_01', [6, -4, 6], [4, 1, 4]), block('lift_01', [9.5, -3.9, 5], [2.4, 0.5, 2.4])], [lift]), []);
});

test('se dalla fossa si passa solo ad altre fosse, sono tutte vicoli ciechi', () => {
  assert.deepEqual(deadEnds([block('pit_01', [6, -4, 6], [4, 1, 4]), block('pit_02', [6, -4.5, 12], [4, 1, 4])]), ['pit_01', 'pit_02']);
});

test('una superficie che non si può raggiungere non è un vicolo cieco', () => {
  assert.deepEqual(deadEnds([block('far_01', [6, -4, 40], [4, 1, 4])]), []);
});

test('da una piattaforma mobile senza uscite si può sempre cadere e ripartire', () => {
  const raft: Mover = { entity_id: 'raft_01', offset: [0, 0, 3], period_s: 5, phase: 0 };
  assert.deepEqual(deadEnds([block('raft_01', [6, -4, 6], [3, 0.5, 3])], [raft]), []);
});

test('sale anche su un blocco appoggiato in mezzo alla superficie di partenza', () => {
  const level = levelWith([block('platform_00', [0, -0.5, 0], [12, 1, 6]), block('platform_01', [3, 0.6, 0], [2, 1.2, 2]), block('platform_02', [3.5, 1.9, 4.4], [3, 1, 2])], { goalAt: [3.5, 4.4] });
  const report = playtest(level);
  assert.ok(report.completable, report.reason);
  assert.deepEqual(report.path, ['platform_00', 'platform_01', 'platform_02']);
});

test('vede una fossa anche se il suo punto più vicino sta sotto i piedi', () => {
  const report = playtest(levelWith([block('platform_00', [0, -0.5, 0], [4, 1, 4]), block('pit_01', [0, -5, 0], [9, 1, 9])], { goalAt: [1, 1] }));
  assert.deepEqual(report.dead_ends, ['pit_01']);
});

// Giro completo: tutte le monete, non solo la strada più breve.

/** Rigioca un giro da zero: è l'unica prova che conta. */
const replayed = (level: Level, { tape }: Tour) => {
  const sim = new GameSimulation(level);
  for (const input of tape) sim.step(input);
  const { status, deaths, collected } = sim.state;
  sim.dispose();
  return { status, deaths, collected: [...collected].sort() };
};
const withCoins = (coins: Vec3[], ...extra: ReturnType<typeof block>[]) => levelWith([...road(), ...extra], { goalAt: [12, 0], coins });

test('il giro completo devia per le monete e torna sulla strada, senza cadere', () => {
  const level = withCoins([[6, 0.8, 6], [12, 0.8, -6]], block('platform_08', [6, -0.5, 6], [3, 1, 3]), block('platform_09', [12, -0.5, -6], [3, 1, 3]));
  assert.deepEqual(playtest(level).collectibles.map(({ on_path }) => on_path), [false, false], 'la strada breve le ignora');
  const full = tour(level)!;
  assert.deepEqual(full.collected, ['coin_0', 'coin_1']);
  assert.deepEqual(replayed(level, full), { status: 'completed', deaths: 0, collected: ['coin_0', 'coin_1'] });
});

test('una moneta irraggiungibile, o che costa la vita, resta dov’è', () => {
  // La seconda sta nel vuoto: la si tocca solo cadendo.
  const level = withCoins([[6, 9, 0], [6, 0.6, 4.6], [6, 1.8, 0]]);
  assert.deepEqual(playtest(level).collectibles.map(({ reachable }) => reachable), [false, false, true]);
  const full = tour(level)!;
  assert.deepEqual(full.collected, ['coin_2']);
  assert.deepEqual(replayed(level, full), { status: 'completed', deaths: 0, collected: ['coin_2'] });
});

test('senza monete il giro completo è la strada breve; senza strada non c’è giro', () => {
  assert.equal(tour(withCoins([]))!.duration_s, playtest(withCoins([])).duration_s);
  assert.equal(tour(gap(9)), null);
});
