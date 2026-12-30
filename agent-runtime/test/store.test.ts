import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { Store } from '../src/kernel/store.ts';

const folder = mkdtempSync(join(tmpdir(), 'store-'));
after(() => rmSync(folder, { recursive: true, force: true }));

test('un registro che non si riesce ad aprire non resta occupato', (context) => {
  // Su Windows un file rimasto aperto non si può né cancellare né spostare, finché il processo vive.
  const close = context.mock.method(DatabaseSync.prototype, 'close');
  const path = join(folder, 'rovinato.sqlite');
  writeFileSync(path, 'questo non è un registro, e deve essere abbastanza lungo da sembrare un file vero'.repeat(20));
  assert.throws(() => new Store(path), /not a database/);
  assert.equal(close.mock.callCount(), 1);
});
