import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { parseCounters, parseNvidiaSmi, summarize, type Sample } from './measure.ts';

test('legge l’uscita di nvidia-smi', () => {
  assert.deepEqual(parseNvidiaSmi('NVIDIA GeForce RTX 4070, 581.29, 12282, 1130\r\n'), {
    name: 'NVIDIA GeForce RTX 4070', driver: '581.29', total_mb: 12282, used_mb: 1130,
  });
});

test('un’uscita inattesa di nvidia-smi è un errore chiaro', () => {
  assert.throws(() => parseNvidiaSmi('NVIDIA-SMI has failed'), /nvidia-smi/);
  assert.throws(() => parseNvidiaSmi('RTX, 1.0, [N/A], [N/A]'), /nvidia-smi/);
});

test('somma la memoria condivisa di tutti gli adattatori, uno o più', () => {
  assert.equal(parseCounters('{"Name":"luid_a","SharedUsage":104857600}'), 100);
  assert.equal(parseCounters('[{"Name":"luid_a","SharedUsage":104857600},{"Name":"luid_b","SharedUsage":52428800}]'), 150);
});

test('contatori assenti valgono null, non zero', () => {
  assert.equal(parseCounters(''), null);
  assert.equal(parseCounters('[]'), null);
});

test('il riepilogo riporta minimo, mediana e massimo', () => {
  const samples: Sample[] = [900, 1000, 1500].map((dedicated_mb, index) => ({ at_ms: index * 1000, dedicated_mb, shared_mb: 80 + index }));
  assert.deepEqual(summarize(samples), {
    dedicated_mb: { min: 900, median: 1000, max: 1500 },
    shared_mb: { min: 80, median: 81, max: 82 },
  });
  assert.equal(summarize(samples.map((sample) => ({ ...sample, shared_mb: null }))).shared_mb, null);
});

// Su Windows nvidia-smi sta in System32 e si trova anche con PATH vuoto.
test('senza GPU NVIDIA il comando si ferma con una spiegazione', { skip: process.platform === 'win32' }, () => {
  const script = fileURLToPath(new URL('measure.ts', import.meta.url));
  const run = spawnSync(process.execPath, [script, '--label', 'prova', '--seconds', '1'], { encoding: 'utf8', env: { ...process.env, PATH: '', Path: '' } });
  assert.equal(run.status, 2);
  assert.match(run.stderr, /nvidia-smi non trovato/);
});
