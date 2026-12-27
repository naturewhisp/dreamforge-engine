import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { randomTrial } from '../../../tools/conformance/random.ts';

test('engine-core non dipende da agent-runtime (ADR-001)', () => {
  const directory = new URL('../src/', import.meta.url);
  for (const name of readdirSync(directory, { recursive: true, encoding: 'utf8' }).filter((file) => file.endsWith('.ts'))) {
    const imports = [...readFileSync(new URL(name, directory), 'utf8').matchAll(/from '([^']+)'/g)].map((match) => match[1]!);
    for (const path of imports) assert.ok(/^(\.\.?\/[\w./]*|node:.*|ajv.*|@dimforge\/.*|esbuild|playwright-core)$/.test(path) && !path.includes('agent-runtime'), `${name} importa ${path}`);
  }
});

test('100 stanze casuali: nessun difetto mancato, nessun falso allarme', () => {
  const { missed, falseAlarms, examples, worstError } = randomTrial(4, 100);
  assert.deepEqual({ missed, falseAlarms }, { missed: 0, falseAlarms: 0 }, examples.join('\n'));
  assert.ok(worstError < 1e-4);
});
