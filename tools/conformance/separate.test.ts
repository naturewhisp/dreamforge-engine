import assert from 'node:assert/strict';
import { test } from 'node:test';
import { separateTrial } from './separate.ts';

test('mucchi casuali: la separazione risolve la coppia e non crea altri difetti', () => {
  const { calls, broken, examples } = separateTrial(5, 60, { compare: false });
  assert.ok(calls > 60, `${calls} chiamate`);
  assert.equal(broken, 0, examples.join('\n'));
});
