import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { checkLevel, evaluateLevel, type GameConcept } from '@dreamforge/engine-web';
import { compile } from '../src/blueprint.ts';
import { designLevel } from '../src/design_level.ts';
import { MockDesigner } from '../src/mock_designer.ts';

const concept: GameConcept = JSON.parse(readFileSync(new URL('../../contracts/examples/game_concept/valid/rooftops.json', import.meta.url), 'utf8'));

test('il progetto ingenuo produce un livello valido e completabile', () => {
  const level = compile(MockDesigner.naive(1), concept, 'level_naive');
  assert.deepEqual(checkLevel(level), []);
  assert.deepEqual(evaluateLevel(level, concept).blocked_by, []);
});

test('vuoto e dislivello scritti nel progetto sono quelli misurati nel livello', () => {
  const blueprint = MockDesigner.naive(1);
  Object.assign(blueprint.steps[1]!, { gap: 2.7, rise: 0.8 });
  const { edges } = evaluateLevel(compile(blueprint, concept, 'level_test'), concept).playtest!;
  assert.deepEqual([edges[1]!.gap, edges[1]!.rise], [2.7, 0.8]);
});

test('il ciclo migliora il livello, non peggiora mai ed è ripetibile', () => {
  const run = () => designLevel(concept, { seed: 5, iterations: 40, patience: 40, trials: 8 });
  const [first, second] = [run(), run()];
  assert.ok(first.evaluation.total > first.versions[0]!.evaluation.total + 0.05, String(first.evaluation.total));
  const totals = first.versions.map(({ evaluation }) => evaluation.total);
  assert.deepEqual(totals, [...totals].sort((a, b) => a - b));
  assert.deepEqual(first.champion, second.champion);
});
