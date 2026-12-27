import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { validateContract, type SchemaName } from '../src/schema.ts';

const text = readFileSync(new URL('../../../docs/04_contratti_dati.md', import.meta.url), 'utf8');
const blocks = [...text.matchAll(/```json\n(.*?)```/gs)].map((match) => JSON.parse(match[1]!));

const recognise: [SchemaName, string][] = [
  ['scene', 'entities'],
  ['scene_delta', 'delta_id'],
  ['snapshot', 'snapshot_id'],
  ['verification_report', 'report_id'],
  ['critique_report', 'critique_id'],
  ['decision', 'decision_id'],
  ['mandate', 'mandate_id'],
  ['class_catalog', 'chair'],
  ['level_delta', 'rule_operations'],
  ['play_record', 'record_id'],
  ['game_concept', 'pillars'],
];

test('lo schema del registro nella documentazione è quello in uso', () => {
  const schema = readFileSync(new URL('../../../agent-runtime/src/kernel/schema.sql', import.meta.url), 'utf8').replaceAll('\r\n', '\n').trim();
  assert.ok(text.replaceAll('\r\n', '\n').includes(schema), 'docs/04, §8, non coincide con schema.sql');
});

for (const [name, key] of recognise) {
  test(`l'esempio di ${name} nella documentazione rispetta lo schema`, () => {
    const block = blocks.find((candidate) =>
      name === 'snapshot' ? key in candidate && 'views' in candidate : key in candidate,
    );
    assert.ok(block, `nessun esempio di ${name} nel documento`);
    assert.deepEqual(validateContract(name, block), []);
  });
}
