import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkLevel } from '../../src/game/level.ts';
import { GameSimulation, IDLE, PLAYER, type Input } from '../../src/game/simulation.ts';
import type { Level } from '../../src/game/types.ts';
import type { Entity, Vec3 } from '../../src/types.ts';
import { block, exampleLevel, levelWith } from './helpers.ts';

const RIGHT: Input = { x: 1, z: 0, jump: false };
const JUMP: Input = { x: 0, z: 0, jump: true };
const run = (sim: GameSimulation, input: Input, ticks: number) => { for (let i = 0; i < ticks; i++) sim.step(input); };
const near = (actual: number, expected: number, tolerance: number) => assert.ok(Math.abs(actual - expected) <= tolerance, `atteso ${expected}, ottenuto ${actual}`);

const FLOOR = block('platform_00', [0, -0.5, 0], [60, 1, 60]);
const flat = (over: Partial<Parameters<typeof levelWith>[1]> = {}) => levelWith([FLOOR], { goalAt: [25, 25], ...over });

test('il livello di esempio è valido', () => assert.deepEqual(checkLevel(exampleLevel()), []));

const broken: [string, string, (level: Level) => void][] = [
  ['traguardo inesistente', '/rules/goal_id', (l) => { l.rules.goal_id = 'nowhere'; }],
  ['pericolo inesistente', '/rules/hazard_ids/0', (l) => { l.rules.hazard_ids = ['nowhere']; }],
  ['un oggetto con due ruoli', '/rules/collectible_ids/0', (l) => { l.rules.collectible_ids = ['spikes_01']; }],
  ['partenza nel vuoto', '/rules/player_spawn', (l) => { l.rules.player_spawn = [3, 0, 0]; }],
  ['traguardo su una piattaforma mobile', '/rules/movers/0/entity_id', (l) => { l.rules.movers = [{ entity_id: 'platform_02', offset: [0, 1, 0], period_s: 4, phase: 0 }]; }],
  ['scena non valida', '/scene/entities/0/material_id', (l) => { l.scene.entities[0]!.material_id = 'mat_gold'; }],
];
for (const [name, path, change] of broken) {
  test(`checkLevel segnala: ${name}`, () => {
    const level = exampleLevel();
    change(level);
    const errors = checkLevel(level);
    assert.ok(errors.some((error) => error.path === path), JSON.stringify(errors));
  });
}

test('non si riparte mai dentro un pericolo, nemmeno se lo si tocca mentre il gioco salva il punto di ripartenza', () => {
  // Trovato dal giocatore con limiti umani: 10.529 morti di fila, una a ogni passo, senza premere niente.
  const [left, right] = [block('platform_00', [-10, -0.5, 0], [20, 1, 60]), block('platform_01', [20, -0.5, 0], [40, 1, 60])];
  for (let far = 0.8; far < 2.4; far += 0.05) {
    const sim = new GameSimulation(levelWith([left, right], { goalAt: [25, 25], hazards: [[far, 0]] }));
    sim.step(IDLE);
    for (let tick = 0; tick < 180 && sim.state.deaths === 0; tick++) sim.step(RIGHT);
    run(sim, IDLE, 30);
    assert.equal(sim.state.deaths, 1, `pericolo a ${far.toFixed(2)} m dal bordo`);
  }
});

test('il giocatore parte appoggiato e fermo', () => {
  const sim = new GameSimulation(flat());
  run(sim, IDLE, 30);
  assert.ok(sim.state.grounded);
  near(sim.feet[1], 0, 0.03);
  near(sim.feet[0], 0, 1e-6);
});

test('correndo raggiunge la velocità massima e la mantiene', () => {
  const sim = new GameSimulation(flat());
  run(sim, RIGHT, 30);
  const before = sim.feet[0];
  run(sim, RIGHT, 60);
  near(sim.feet[0] - before, PLAYER.speed, 0.1);
});

test('il salto arriva all’altezza dichiarata e torna a terra', () => {
  const sim = new GameSimulation(flat());
  run(sim, IDLE, 10);
  let top = 0;
  sim.step(JUMP);
  for (let i = 0; i < 90; i++) { sim.step(IDLE); top = Math.max(top, sim.feet[1]); }
  near(top, PLAYER.jumpHeight, 0.12);
  assert.ok(sim.state.grounded);
});

test('tenere premuto il salto non fa rimbalzare', () => {
  const sim = new GameSimulation(flat());
  run(sim, JUMP, 90);
  assert.ok(sim.state.grounded);
});

test('un muro ferma il giocatore', () => {
  const sim = new GameSimulation(flat({ extra: [block('platform_01', [4, 1.5, 0], [1, 3, 6])] }));
  run(sim, RIGHT, 120);
  near(sim.feet[0], 3.5 - PLAYER.radius, 0.06);
});

test('cadere nel vuoto costa una vita e riporta alla partenza', () => {
  const sim = new GameSimulation(levelWith([block('platform_00', [0, -0.5, 0], [4, 1, 4]), block('platform_01', [20, -0.5, 0], [4, 1, 4])], { goalAt: [20, 0] }));
  for (let i = 0; i < 300 && sim.state.deaths === 0; i++) sim.step(RIGHT);
  assert.equal(sim.state.deaths, 1);
  assert.deepEqual(sim.events, ['death']);
  run(sim, IDLE, 60);
  near(sim.feet[0], 0, 0.05);
});

test('dopo una caduta si riparte dall’ultima piattaforma fissa raggiunta', () => {
  const level = levelWith([block('platform_00', [0, -0.5, 0], [4, 1, 4]), block('platform_01', [4.1, -0.5, 0], [4, 1, 4]), block('platform_02', [30, -0.5, 0], [4, 1, 4])], { goalAt: [30, 0] });
  const sim = new GameSimulation(level);
  for (let i = 0; i < 400 && sim.state.deaths === 0; i++) sim.step(RIGHT);
  assert.equal(sim.state.deaths, 1);
  assert.ok(sim.feet[0] > 2.1 && sim.feet[0] < 5.5, String(sim.feet[0]));
  run(sim, IDLE, 60);
  assert.ok(sim.state.grounded && sim.state.deaths === 1);
});

test('una piattaforma mobile non diventa un punto di ripartenza', () => {
  const level = levelWith([block('platform_00', [0, -0.5, 0], [4, 1, 4]), block('platform_01', [4.1, -0.5, 0], [4, 1, 4]), block('platform_02', [30, -0.5, 0], [4, 1, 4])], { goalAt: [30, 0], movers: [{ entity_id: 'platform_01', offset: [0, 0.2, 0], period_s: 9, phase: 0 }] });
  const sim = new GameSimulation(level);
  for (let i = 0; i < 400 && sim.state.deaths === 0; i++) sim.step(RIGHT);
  near(sim.feet[0], 0, 0.05);
});

test('toccare un pericolo costa una vita, una moneta si raccoglie una volta, il traguardo chiude il livello', () => {
  const hazard = new GameSimulation(flat({ hazards: [[3, 0]] }));
  run(hazard, RIGHT, 40);
  assert.equal(hazard.state.deaths, 1);

  const sim = new GameSimulation(flat({ coins: [[2, 1, 0]], goalAt: [5, 0] }));
  run(sim, RIGHT, 35);
  assert.deepEqual(sim.state.collected, ['coin_0']);
  run(sim, RIGHT, 60);
  assert.equal(sim.state.status, 'completed');
  const { tick } = sim.state;
  run(sim, RIGHT, 10);
  assert.equal(sim.state.tick, tick, 'a livello finito il tempo si ferma');
});

test('una piattaforma mobile trasporta chi ci sta sopra', () => {
  const level = levelWith([block('platform_00', [0, -0.5, 0], [3, 1, 3]), block('platform_01', [30, -0.5, 0], [3, 1, 3])], { goalAt: [30, 0], movers: [{ entity_id: 'platform_00', offset: [4, 2, 0], period_s: 4, phase: 0 }] });
  const sim = new GameSimulation(level);
  run(sim, IDLE, 120);
  near(sim.feet[0], 4, 0.05);
  near(sim.feet[1], 2, 0.05);
  run(sim, IDLE, 120);
  near(sim.feet[0], 0, 0.05);
  assert.equal(sim.state.deaths, 0);
});

test('gli stessi comandi danno sempre la stessa partita, anche riprendendo da metà', () => {
  const level = exampleLevel();
  const tape = Array.from({ length: 400 }, (_, i): Input => ({ x: Math.sin(i / 9), z: Math.cos(i / 13), jump: i % 37 < 4 }));
  const [a, b] = [new GameSimulation(level), new GameSimulation(level)];
  tape.forEach((input) => a.step(input));
  tape.slice(0, 150).forEach((input) => b.step(input));
  const middle = b.save();
  tape.slice(150, 300).forEach((input) => b.step(input));
  b.restore(middle);
  tape.slice(150).forEach((input) => b.step(input));
  assert.deepEqual(b.state, a.state);
});

// Piattaforme mobili che investono chi gioca.

const struck = (scale: Vec3, position: Vec3, offset: Vec3, spawn: Vec3, extra: Entity[] = []) => {
  const level = levelWith([block('platform_00', [0, -0.5, 0], [20, 1, 6]), block('mover_01', position, scale), ...extra], { goalAt: [9, 0], movers: [{ entity_id: 'mover_01', offset, period_s: 4, phase: 0 }] });
  level.rules.player_spawn = spawn;
  return level;
};
const wait = (sim: GameSimulation, ticks: number) => { for (let tick = 0; tick < ticks; tick++) sim.step(IDLE); };

test('una piattaforma che scende addosso costa una vita, e non attraversa chi gioca', () => {
  const sim = new GameSimulation(struck([2, 0.5, 2], [3, 3.6, 0], [0, -3, 0], [0, 0, 0]));
  while (sim.feet[0] < 3) sim.step({ x: 1, z: 0, jump: false });
  wait(sim, 200);
  assert.equal(sim.state.deaths, 1);
  assert.ok(Math.abs(sim.feet[0]) < 0.5 && Math.abs(sim.feet[1]) < 0.05, `si riparte dalla partenza: ${sim.feet}`);
});

test('una piattaforma che arriva di lato spinge senza togliere vite', () => {
  const sim = new GameSimulation(struck([2, 1.2, 2], [-5, 0.8, 0], [6, 0, 0], [0, 0, 2.5]));
  while (sim.feet[2] > 0) sim.step({ x: -0.3, z: -1, jump: false });
  const before = sim.feet[0];
  wait(sim, 120);
  assert.equal(sim.state.deaths, 0);
  assert.ok(sim.feet[0] > before + 1, `spinto da ${before} a ${sim.feet[0]}`);
});

test('chi resta schiacciato contro un muro perde una vita', () => {
  const sim = new GameSimulation(struck([2, 1.2, 2], [-5, 0.8, 0], [4, 0, 0], [0, 0, 2.5], [block('wall_01', [0.5, 1, -0.4], [1, 2, 3])]));
  while (sim.feet[2] > 0 && sim.state.tick < 60) sim.step({ x: -0.55, z: -1, jump: false });
  wait(sim, 120);
  assert.equal(sim.state.deaths, 1);
});

test('non si riparte mai sulla corsa di una piattaforma mobile', () => {
  const level = struck([2, 0.5, 2], [6, 3.6, 0], [0, -3, 0], [-9, 0, 0]);
  level.scene.entities.push(block('platform_01', [6, 0.05, 0], [2, 0.1, 2]));
  const sim = new GameSimulation(level);
  while (sim.feet[0] < 6) sim.step({ x: 1, z: 0, jump: false });
  wait(sim, 15);
  assert.equal(sim.state.ground, 'platform_01');
  assert.equal(sim.state.checkpoint.ground, 'platform_00');
});

test('la partenza sulla corsa di una piattaforma mobile non è ammessa', () => {
  assert.deepEqual(checkLevel(struck([2, 0.5, 2], [3, 3.6, 0], [0, -3, 0], [0, 0, 0])), []);
  assert.match(checkLevel(struck([2, 0.5, 2], [3, 3.6, 0], [0, -3, 0], [3, 0, 0])).map(({ message }) => message).join(), /corsa di mover_01/);
});
