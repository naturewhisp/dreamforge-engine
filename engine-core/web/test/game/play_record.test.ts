import assert from 'node:assert/strict';
import { test } from 'node:test';
import { levelHash } from '../../src/game/level_delta.ts';
import { PlayRecorder } from '../../src/game/play_record.ts';
import { replayPlay } from '../../src/game/play_review.ts';
import { playtest } from '../../src/game/playtest.ts';
import { GameSimulation, type Input } from '../../src/game/simulation.ts';
import { validateContract } from '../../src/schema.ts';
import { exampleLevel } from './helpers.ts';

const level = exampleLevel();
/** Gioca come fa la pagina: il comando passa dal registratore prima di arrivare alla simulazione. */
const play = (inputs: Input[]) => {
  const [sim, recorder] = [new GameSimulation(level), new PlayRecorder(level.level_id, levelHash(level))];
  for (const input of inputs) sim.step(recorder.push(input));
  return recorder.finish('play_0001', sim.state);
};
const fall = Array.from({ length: 150 }, (_, tick): Input => ({ x: 0.123456, z: Math.sin(tick / 9) * 0.01 + 0.99, jump: false }));

test('una partita registrata si rigioca identica', () => {
  const record = play(playtest(level).tape);
  assert.deepEqual(validateContract('play_record', record), []);
  assert.equal(record.outcome.status, 'completed');
  assert.deepEqual(replayPlay(level, JSON.parse(JSON.stringify(record))), { problem: null, falls: [], left_at: null });
});

test('di una partita abbandonata si sa dove si è caduti e dove si è smesso', () => {
  const record = play(fall);
  assert.equal(record.outcome.status, 'abandoned');
  assert.ok(record.outcome.deaths > 0);
  const { problem, falls, left_at } = replayPlay(level, record);
  assert.equal(problem, null);
  assert.deepEqual([falls.length, falls[0]!.after], [record.outcome.deaths, 'platform_00']);
  assert.equal(left_at, 'platform_00');
});

test('comandi uguali occupano una sola voce, e quelli analogici si arrotondano prima di giocarli', () => {
  assert.equal(play(Array.from({ length: 90 }, () => ({ x: 0, z: 0, jump: false }))).inputs.length, 1);
  assert.deepEqual(new PlayRecorder('level_a', 'sha256:0').push({ x: 0.123456, z: -0.9999, jump: true }), { x: 0.12, z: -1, jump: true });
});

test('una partita alterata, di un altro livello o con altre regole è rifiutata col motivo', () => {
  const record = play(fall);
  assert.match(replayPlay(level, { ...record, outcome: { ...record.outcome, deaths: 0 } }).problem!, /cadute/);
  assert.match(replayPlay(level, { ...record, level_hash: `sha256:${'0'.repeat(64)}` }).problem!, /livello/);
  assert.match(replayPlay(level, { ...record, rules_version: '0.0.1' }).problem!, /regole/);
});
