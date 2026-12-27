import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { ConformanceCase, ConformanceFile } from '../../../tools/conformance/cases.ts';
import { generate, serialize } from '../../../tools/conformance/generate.ts';
import type { Scene } from '../src/types.ts';
import { verify } from '../src/verifier.ts';

const directory = new URL('../../../contracts/conformance/', import.meta.url);
const names = readdirSync(directory).filter((name) => name.endsWith('.json')).sort();
/** Permette di lavorare sulla sola calibrazione: SPLIT=calibration npm test. */
const split = process.env['SPLIT'];

function patched(scene: Scene, patch: ConformanceCase['patch']): Scene {
  const copy = structuredClone(scene);
  for (const { path, value } of patch) {
    const keys = path.split('/').slice(1);
    const last = keys.pop()!;
    const parent = keys.reduce((node: any, key) => node[key], copy as unknown);
    parent[last] = value;
  }
  return copy;
}

test('il set sintetico ha 20 scene, metà di calibrazione e metà di verifica', () => {
  const files: ConformanceFile[] = names.map((name) => JSON.parse(readFileSync(new URL(name, directory), 'utf8')));
  assert.deepEqual(['calibration', 'verification'].map((kind) => files.filter((file) => file.split === kind).length), [10, 10]);
});

test('i file salvati corrispondono al generatore', () => {
  for (const file of generate()) {
    assert.equal(readFileSync(new URL(`${file.scene.scene_id}.json`, directory), 'utf8'), serialize(file), file.scene.scene_id);
  }
});

for (const name of names) {
  const file: ConformanceFile = JSON.parse(readFileSync(new URL(name, directory), 'utf8'));
  if (split && file.split !== split) continue;
  for (const { case_id, patch, expected } of file.cases) {
    test(`${file.split}: ${case_id}`, () => {
      const report = verify(patched(file.scene, patch), { reportId: 'ver_test' });
      const failing = report.checks.filter(({ status }) => status === 'fail');
      const found = failing.map(({ check, quantity, entity_ids }) =>
        `${check}.${quantity}:${(check === 'penetration' ? entity_ids : entity_ids.slice(0, 1)).join('+')}`).sort();
      assert.deepEqual({ result: report.result, failures: found }, { result: expected.result, failures: [...expected.failures].sort() });
      if (expected.measured === undefined) return;
      const [quantity] = (expected.failures[0] ?? `support.gap:${file.subject}`).split(':');
      const measured = report.checks.find((check) =>
        `${check.check}.${check.quantity}` === quantity && check.entity_ids.includes(file.subject) && (failing.length === 0 || check.status === 'fail'),
      )!.measured!;
      assert.ok(Math.abs(measured - expected.measured) <= 1e-3, `atteso ${expected.measured}, misurato ${measured}`);
    });
  }
}
