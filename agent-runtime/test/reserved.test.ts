import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { humanTrial, seedProblem } from '../src/reserved.ts';

test('i semi riservati sono rifiutati finché la prova è chiusa', () => {
  const trial = { ...humanTrial(), open: false };
  for (const seed of trial.reserved_seeds) {
    assert.match(seedProblem(seed, trial)!, /riservato/);
    assert.equal(seedProblem(seed, { ...trial, open: true }), null);
  }
  assert.equal(seedProblem(trial.warm_up_seed, trial), null);
});

test('il progettista a riga di comando non parte con un seme riservato', () => {
  const [seed] = humanTrial().reserved_seeds;
  const run = spawnSync(process.execPath, [fileURLToPath(new URL('../src/design_cli.ts', import.meta.url)), '--concept', 'examples/games/rooftops/concept.json', '--out', '/dev/null/x', '--seed', String(seed)], { encoding: 'utf8' });
  assert.equal(run.status, 2);
  assert.match(run.stderr, /riservato/);
});
