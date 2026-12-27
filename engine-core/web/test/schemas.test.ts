import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { SCHEMA_NAMES, validateContract } from '../src/schema.ts';

const examples = new URL('../../../contracts/examples/', import.meta.url);
const read = (path: string) => JSON.parse(readFileSync(new URL(path, examples), 'utf8'));

test('ogni schema ha almeno un esempio valido e uno non valido', () => {
  assert.deepEqual(readdirSync(examples).sort(), [...SCHEMA_NAMES].sort());
  for (const name of SCHEMA_NAMES) {
    assert.ok(readdirSync(new URL(`${name}/valid/`, examples)).length > 0, name);
    assert.ok(readdirSync(new URL(`${name}/invalid/`, examples)).length > 0, name);
  }
});

for (const name of SCHEMA_NAMES) {
  for (const file of readdirSync(new URL(`${name}/valid/`, examples))) {
    test(`${name}: accetta ${file}`, () => {
      assert.deepEqual(validateContract(name, read(`${name}/valid/${file}`)), []);
    });
  }
  for (const file of readdirSync(new URL(`${name}/invalid/`, examples))) {
    const example = read(`${name}/invalid/${file}`);
    test(`${name}: rifiuta ${file} (${example.why})`, () => {
      const errors = validateContract(name, example.instance);
      assert.ok(errors.length > 0, 'accettato per errore');
      assert.ok(
        errors.some((error) => error.path === example.expected_path),
        `atteso un errore in "${example.expected_path}", trovati: ${JSON.stringify(errors)}`,
      );
    });
  }
}
