import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deadEndTrial } from './dead_ends.ts';

test('livelli casuali: nessun vicolo cieco mancato, nessun falso allarme', () => {
  const { levels, pits, missed, falseAlarms, examples } = deadEndTrial(4, 12, { wander: false });
  assert.deepEqual({ levels, pits, missed, falseAlarms }, { levels: 12, pits: 3, missed: 0, falseAlarms: 0 }, examples.join('\n'));
});
