import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyLevelDelta, levelHash } from '../../src/game/level_delta.ts';
import { checkLevel } from '../../src/game/level.ts';
import type { LevelDelta, RuleOperation } from '../../src/game/types.ts';
import { exampleLevel } from './helpers.ts';

const level = exampleLevel();
const delta = (over: Partial<LevelDelta> = {}): LevelDelta => ({
  schema_version: '0.1', delta_id: 'delta_0001', level_id: level.level_id, base_state_hash: levelHash(level), extends_attempt_id: null,
  author: { role: 'architect', model_profile_id: 'mock', prompt_version_id: 'architect_001' }, intent: 'Prova', scene_operations: [], rule_operations: [], ...over,
});
const applied = (over: Partial<LevelDelta>) => {
  const result = applyLevelDelta(level, delta(over));
  assert.ok(result.ok, JSON.stringify(result));
  return result;
};
const refused = (over: Partial<LevelDelta>, options = {}) => {
  const result = applyLevelDelta(level, delta(over), options);
  assert.ok(!result.ok);
  return result.error;
};
const lift: RuleOperation = { op: 'set_mover', mover: { entity_id: 'platform_01', offset: [0, 1.5, 0], period_s: 5, phase: 0 } };
const spawn = (x: number): RuleOperation => ({ op: 'set_spawn', value: [x, 0, 0] });

test('un delta cambia insieme scena e regole, senza toccare la base', () => {
  const before = structuredClone(level);
  const { level: result, state_hash } = applied({
    scene_operations: [{ op: 'remove_entity', entity_id: 'spikes_01' }],
    rule_operations: [{ op: 'set_hazard', entity_id: 'spikes_01', value: false }],
  });
  assert.deepEqual(level, before);
  assert.deepEqual(result.rules.hazard_ids, []);
  assert.equal(result.scene.entities.some(({ id }) => id === 'spikes_01'), false);
  assert.deepEqual([checkLevel(result), state_hash], [[], levelHash(result)]);
});

test('regole diverse danno hash diversi, l’ordine degli elenchi no', () => {
  const [a, b] = [exampleLevel(), exampleLevel()];
  a.rules.collectible_ids = ['coin_01', 'platform_01'];
  b.rules.collectible_ids = ['platform_01', 'coin_01'];
  assert.equal(levelHash(a), levelHash(b));
  assert.notEqual(levelHash(a), levelHash(level));
  b.scene.entities.reverse();
  assert.equal(levelHash(a), levelHash(b));
});

test('se una regola resta orfana il delta è respinto per intero', () => {
  const error = refused({ scene_operations: [{ op: 'remove_entity', entity_id: 'spikes_01' }] });
  assert.equal(error.code, 'invalid_result');
  assert.match(JSON.stringify(error.details), /spikes_01/);
});

test('base superata, livello sbagliato e forma sbagliata hanno codici diversi', () => {
  assert.equal(refused({ rule_operations: [lift], base_state_hash: `sha256:${'0'.repeat(64)}` }).code, 'stale_base');
  assert.equal(refused({ rule_operations: [lift], level_id: 'level_other' }).code, 'wrong_level');
  assert.equal(refused({}).code, 'invalid_schema');
  assert.equal(refused({ rule_operations: [{ op: 'remove_mover', entity_id: 'platform_01' }] }).code, 'unknown_id');
  assert.equal(refused({ scene_operations: [{ op: 'translate', entity_id: 'nothing', axis: 'x', value: 1 }] }).code, 'unknown_entity');
});

test('un delta correttivo riparte dalle operazioni del tentativo precedente', () => {
  const first = applied({ rule_operations: [spawn(0.5)] });
  const second = applyLevelDelta(level, delta({ extends_attempt_id: 'att_0001', rule_operations: [spawn(0)] }), { previous: first.expanded });
  assert.ok(second.ok, JSON.stringify(second));
  assert.equal(second.state_hash, levelHash(level));
  assert.equal(second.expanded.rule_operations.length, 2);
  assert.equal(refused({ rule_operations: [lift], extends_attempt_id: 'att_0001' }).code, 'previous_attempt_mismatch');
});
