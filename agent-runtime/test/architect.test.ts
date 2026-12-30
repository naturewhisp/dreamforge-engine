import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { applyLevelDelta, checkLevel, levelHash, validateContract, type GameConcept } from '@dreamforge/engine-web';
import { compile, decompile, LEVEL_AREA, type Blueprint } from '../src/blueprint.ts';
import { diffLevels } from '../src/diff.ts';
import { MockDesigner } from '../src/mock_designer.ts';
import { mockArchitect } from '../src/roles/mock.ts';

const concept: GameConcept = JSON.parse(readFileSync(new URL('../../contracts/examples/game_concept/valid/rooftops.json', import.meta.url), 'utf8'));
const build = (blueprint: Blueprint) => compile(blueprint, concept, 'level_draft', LEVEL_AREA);

/** Progetti molto diversi tra loro, ottenuti con tante modifiche a caso. */
function* blueprints(count: number): Generator<Blueprint> {
  for (let seed = 1; seed <= count; seed++) {
    const designer = new MockDesigner(concept, seed * 7919);
    let blueprint = MockDesigner.naive(1);
    for (let change = 0; change < 30; change++) blueprint = designer.propose(blueprint, (['variety', 'exploration', 'pacing', 'readability'] as const)[change % 4]!, { playtest: null });
    yield blueprint;
  }
}

test('dal livello si ricava lo stesso progetto da cui è nato', () => {
  for (const blueprint of blueprints(40)) assert.equal(levelHash(build(decompile(build(blueprint)))), levelHash(build(blueprint)));
});

test('la differenza tra due livelli, applicata al primo, dà esattamente il secondo', () => {
  const levels = [...blueprints(40)].map(build).filter((level) => checkLevel(level).length === 0);
  assert.ok(levels.length > 30, `solo ${levels.length} livelli validi`);
  for (let index = 1; index < levels.length; index++) {
    const [from, to] = [levels[index - 1]!, levels[index]!];
    const result = applyLevelDelta(from, {
      schema_version: '0.1', delta_id: 'delta_0001', level_id: from.level_id, base_state_hash: levelHash(from), extends_attempt_id: null,
      author: { role: 'architect', model_profile_id: 'mock', prompt_version_id: 'architect_mock' }, intent: 'Prova', ...diffLevels(from, to),
    });
    assert.ok(result.ok, JSON.stringify(result));
    assert.equal(result.state_hash, levelHash(to));
  }
});

test('il progettista simulato consegna un delta valido, e a parità di richiesta sempre lo stesso', () => {
  const level = build(MockDesigner.naive(1));
  const request = { level, concept, focus: 'pacing', defect: null, boldness: 1, seed: 3, serial: 5, playtest: null, findings: [] } as const;
  const delta = mockArchitect({ ...request, findings: [], rules: [] });
  assert.deepEqual(validateContract('level_delta', delta), []);
  assert.deepEqual(delta, mockArchitect({ ...request, findings: [], rules: [] }));
  assert.ok(applyLevelDelta(level, delta).ok);
  assert.notDeepEqual(delta, mockArchitect({ ...request, findings: [], rules: [], serial: 6 }));
});
