import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const scene = join(root, 'examples/floating_chair.scene.json');
const delta = join(root, 'examples/lower_chair.delta.json');
const cli = (...args: string[]) => spawnSync(process.execPath, [join(root, 'engine-core/web/src/cli.ts'), ...args], { encoding: 'utf8' });

test('verify segnala la sedia sospesa ed esce con 1', () => {
  const run = cli('verify', scene);
  assert.equal(run.status, 1, run.stderr);
  assert.match(run.stdout, /FAIL/);
  assert.match(run.stdout, /support\.gap.*chair_01.*0\.35 m/);
});

test('verify --json produce il rapporto completo', () => {
  assert.equal(JSON.parse(cli('verify', scene, '--json').stdout).result, 'fail');
});

test('apply e poi verify: il percorso completo da riga di comando', () => {
  const out = join(mkdtempSync(join(tmpdir(), 'dreamforge-')), 'fixed.json');
  assert.equal(cli('apply', scene, delta, '--out', out).status, 0);
  assert.equal(JSON.parse(readFileSync(out, 'utf8')).entities[1].transform.position[1], 0.45);
  const run = cli('verify', out, '--base', scene, '--target', 'support:chair_01');
  assert.equal(run.status, 0, run.stdout);
  assert.match(run.stdout, /PASS/);
});

test('hash stampa solo l’hash', () => {
  assert.match(cli('hash', scene).stdout, /^sha256:[0-9a-f]{64}\n$/);
});

test('validate riconosce un file non valido', () => {
  assert.equal(cli('validate', 'scene', scene).status, 0);
  const run = cli('validate', 'mandate', scene);
  assert.equal(run.status, 1);
  assert.match(run.stdout, /mission/);
});

test('errori d’uso ed errori di lettura escono con 2 e una spiegazione', () => {
  const broken = join(mkdtempSync(join(tmpdir(), 'dreamforge-')), 'rotto.json');
  writeFileSync(broken, '{');
  for (const args of [[], ['vola'], ['verify'], ['verify', 'manca.json'], ['verify', broken], ['verify', scene, '--target', 'boh']]) {
    const run = cli(...args);
    assert.equal(run.status, 2, `${args.join(' ')}: ${run.stdout}`);
    assert.ok(run.stderr.length > 0 && !run.stderr.includes('    at '), run.stderr);
  }
});

test('snapshot scrive tre viste di una scena e anche quelle di gioco di un livello', () => {
  const out = mkdtempSync(join(tmpdir(), 'dreamforge-'));
  for (const [file, views] of [[scene, 3], [join(root, 'contracts/examples/level/valid/three_platforms.json'), 5]] as const) {
    const run = cli('snapshot', file, '--out', out);
    assert.equal(run.status, 0, run.stderr);
    assert.equal(JSON.parse(readFileSync(join(out, 'snapshot.json'), 'utf8')).views.length, views);
  }
  assert.equal(cli('snapshot', scene).status, 2);
});
