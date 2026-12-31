import assert from 'node:assert/strict';
import { test } from 'node:test';
import { JumpLog } from '../../src/game/jump_log.ts';
import { GameSimulation, type Input } from '../../src/game/simulation.ts';
import { compile, type Step } from '../../../../agent-runtime/src/blueprint.ts';
import concept from '../../../../examples/demo_game/concept.json' with { type: 'json' };
import type { GameConcept } from '../../src/game/types.ts';

const step = (over: Partial<Step>): Step => ({ direction: 0, gap: 2, rise: 0, width: 5, depth: 5, hazard: false, travel: 0, detour: null, ...over });
const degrees = (angle: number): Input => ({ x: Math.cos((angle * Math.PI) / 180), z: Math.sin((angle * Math.PI) / 180), jump: false });

/** Gioca comandi scelti guardando lo stato, e restituisce il diario dei salti. */
function play(steps: Step[], choose: (sim: GameSimulation) => Input, ticks: number) {
  return record(steps, choose, ticks).entries;
}
function record(steps: Step[], choose: (sim: GameSimulation) => Input, ticks: number): JumpLog {
  const sim = new GameSimulation(compile({ seed: 1, steps }, concept as GameConcept, 'level_log'));
  const log = new JumpLog();
  for (let tick = 0; tick < ticks && sim.state.status === 'playing'; tick++) {
    const before = sim.save();
    sim.step(choose(sim));
    log.observe(sim, before);
  }
  sim.dispose();
  return log;
}

test('un salto riuscito dice da dove, verso dove e con quale mira', () => {
  const entries = play([step({ gap: 3 }), step({})], (sim) => ({ ...degrees(10), jump: sim.state.ground === 'platform_00' && sim.feet[0] > 2 }), 75);
  assert.equal(entries.length, 1);
  assert.deepEqual({ ...entries[0], degrees: null }, { from: 'platform_00', to: 'platform_01', degrees: null, standing: false, end: 'arrivato' });
  assert.ok(Math.abs(entries[0]!.degrees!) <= 14 && entries[0]!.degrees! > 5, `${entries[0]!.degrees}`);
});

test('un saltello sullo stesso tetto non è un errore di mira', () => {
  // Si scavalcano gli spuntoni e ci si ferma sullo stesso tetto; il prossimo è in diagonale.
  const entries = play([step({ gap: 4, hazard: true }), step({ direction: 1, gap: 3 })], (sim) => {
    const [x] = sim.feet;
    return x > 9.6 ? { x: 0, z: 0, jump: false } : { ...degrees(0), jump: (sim.state.ground === 'platform_00' && x > 2.3) || (sim.state.ground === 'platform_01' && x > 7.9) };
  }, 150);
  assert.deepEqual(entries.map(({ from, to, end }) => [from, to, end]), [['platform_00', 'platform_01', 'arrivato'], ['platform_01', 'platform_01', 'stesso tetto']]);
  assert.equal(entries[1]!.degrees, null);
  const still = play([step({})], (sim) => ({ x: 0, z: 0, jump: sim.state.tick === 5 }), 80);
  assert.deepEqual(still, [{ from: 'platform_00', to: 'platform_00', degrees: null, standing: true, end: 'stesso tetto' }]);
});

test('chi prende gli spuntoni del tetto da cui è saltato non mirava al tetto dopo', () => {
  // Partite del 30 e 31 dicembre: sul tetto 3 il diario diceva -43 e -40 gradi. Erano salti dritti sopra gli spuntoni, col tetto dopo in diagonale.
  const [first, second] = play([step({ gap: 4, hazard: true }), step({ direction: 1, gap: 3 })], (sim) => {
    const [x] = sim.feet;
    return x > 8.8 ? { x: 0, z: 0, jump: false } : { ...degrees(0), jump: (sim.state.ground === 'platform_00' && x > 2.3) || (sim.state.ground === 'platform_01' && x > 7.4) };
  }, 150);
  assert.equal(first?.end, 'arrivato');
  assert.deepEqual(second, { from: 'platform_01', to: null, degrees: null, standing: false, end: 'spuntoni' });
});

test('anche un salto da fermi ha una mira, presa dalla strada fatta in aria', () => {
  // Da fermi al bordo: leva e salto nello stesso istante, come fa chi aspetta e poi parte.
  let ready = 0;
  const entries = play([step({ gap: 2 }), step({})], (sim) => {
    if (ready === 0 && sim.feet[0] < 2.2) return degrees(0);
    ready++;
    return ready < 20 ? { x: 0, z: 0, jump: false } : { ...degrees(-15), jump: ready === 20 };
  }, 110);
  assert.equal(entries[0]?.standing, true);
  assert.equal(entries[0]?.end, 'arrivato');
  assert.ok(entries[0]!.degrees! <= -10 && entries[0]!.degrees! >= -22, `${entries[0]!.degrees}`);
});

test('le cadute dicono come: nel vuoto, sugli spuntoni, e se si era saltato', () => {
  const walked = play([step({ gap: 4 })], () => degrees(0), 90);
  assert.deepEqual(walked[0], { from: 'platform_00', to: null, degrees: null, standing: false, end: 'vuoto', jumped: false });
  const run = (gap: number) => play([step({ gap, hazard: true }), step({})], (sim) => ({ ...degrees(0), jump: sim.state.ground === 'platform_00' && sim.feet[0] > 2.3 }), 110);
  assert.deepEqual(run(4)[1], { from: 'platform_01', to: null, degrees: null, standing: false, end: 'spuntoni', jumped: false }, 'atterrato, non ha risaltato in tempo');
  const [flown] = run(2);
  assert.deepEqual([flown?.from, flown?.end, flown?.jumped], ['platform_00', 'spuntoni', undefined], 'ci è atterrato sopra');
  const short = play([step({ gap: 5 })], (sim) => ({ ...degrees(0), jump: sim.state.ground === 'platform_00' && sim.feet[0] > 0 }), 130);
  assert.equal(short[0]?.end, 'vuoto');
  assert.equal(short[0]?.degrees, 0);
});

test('toccare gli spuntoni non è cadere: si contano a parte', () => {
  // Con la leva tenuta avanti si tocca più volte: si riparte vicinissimi agli spuntoni (partita 004).
  const { falls, spikes } = record([step({ gap: 4, hazard: true }), step({})], (sim) => ({ ...degrees(0), jump: sim.state.ground === 'platform_00' && sim.feet[0] > 2.3 }), 110).toll();
  assert.ok(falls === 0 && spikes >= 1, `${falls} cadute, ${spikes} sugli spuntoni`);
  assert.deepEqual(record([step({ gap: 4 })], () => degrees(0), 90).toll(), { falls: 1, spikes: 0 });
});

test('chi si aggrappa al bordo e risale ha fatto un salto solo', () => {
  // Visto in una partita vera: atterrato sullo spigolo del tetto 12, un secondo aggrappato, poi di nuovo su.
  let [hung, climbed] = [0, 0];
  const entries = play([step({ gap: 5.22 }), step({ gap: 1 })], (sim) => {
    const { grounded, ground, tick } = sim.state;
    if (grounded && ground === null && tick > 20) hung++;
    if (ground === 'platform_01') { climbed++; return { x: 0, z: 0, jump: false }; }
    return { ...degrees(0), jump: (ground === 'platform_00' && sim.feet[0] > 2.45) || hung === 10 };
  }, 200);
  assert.ok(hung > 5 && climbed > 0, `aggrappato per ${hung} passi, sul tetto per ${climbed}`);
  assert.deepEqual(entries, [{ from: 'platform_00', to: 'platform_01', degrees: 0, standing: false, end: 'arrivato' }]);
});

test('verso una piattaforma mobile la mira è verso dov’è, non verso dove riposa', () => {
  const steps = [step({ gap: 2, travel: 3 }), step({})];
  const entries = play(steps, (sim) => {
    const offset = sim.moverOffset('platform_01')![2];
    const [x, , z] = sim.feet;
    if (sim.state.tick < 60 || sim.state.ground !== 'platform_00') return sim.state.tick < 60 ? { x: 0, z: 0, jump: false } : degrees(0);
    const heading = (Math.atan2(offset - z, 7 - x) * 180) / Math.PI;
    return { ...degrees(heading), jump: x > 2 };
  }, 170);
  const [first] = entries;
  assert.ok(first && first.degrees !== null && Math.abs(first.degrees) <= 8, JSON.stringify(first));
});
