import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { Lease } from '../../agent-runtime/src/kernel/lease.ts';
import { humanTrial } from '../../agent-runtime/src/reserved.ts';
import { nextSeed, startsOf } from '../race.ts';

const folder = mkdtempSync(join(tmpdir(), 'gara-'));
after(() => rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }));
const log = join(folder, 'races.jsonl');
const race = (...more: string[]) => spawnSync(process.execPath, ['--disable-warning=ExperimentalWarning', fileURLToPath(new URL('../race.ts', import.meta.url)), '--log', log, '--iterations', '2', '--starts', '1', '--jobs', '1', '--game', fileURLToPath(new URL('../../examples/demo_game', import.meta.url)), ...more], { encoding: 'utf8' });

test('le partenze sono sempre nuove, e quelle riservate alle persone non si toccano', () => {
  const { reserved_seeds } = humanTrial();
  const used = new Set(Array.from({ length: Math.min(...reserved_seeds) - 11 }, (_, i) => i + 11));
  assert.equal(nextSeed(new Set()), 11);
  assert.equal(nextSeed(used), Math.max(...reserved_seeds) + 1);
});

test('una partenza finita è una riga in più, si riparte dalla successiva, e la gara ha un solo padrone', () => {
  writeFileSync(log, `${JSON.stringify({ race: 'q3_larga', seed: 11, current: 0.5, challenger: 0.52 })}\n`);
  const { status, stdout, stderr } = race();
  assert.equal(status, 0, stderr);
  assert.match(stdout, /in corso dopo 2 partenze/);
  assert.deepEqual(startsOf('q3_larga', log).map(({ seed }) => seed), [11, 12]);
  const lease = Lease.take(folder)!;
  const before = readFileSync(log, 'utf8');
  assert.equal(race().status, 2);
  assert.equal(readFileSync(log, 'utf8'), before);
  lease.release();
});
