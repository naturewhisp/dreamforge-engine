/** Il margine dopo gli spuntoni, misurato sulle partite vere di una persona. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { levelHash, type Level } from '@dreamforge/engine-web';
import { readPlays } from '../../tools/play_files.ts';
import { crossings } from '../levels/margin.ts';

const game = new URL('../../examples/tetti-al-tramonto/', import.meta.url);
const versions = JSON.parse(readFileSync(new URL('levels/versions.json', game), 'utf8')) as { level: Level }[];
const { records } = readPlays(readFileSync(new URL('playtests/archivio_2026-12-31.jsonl', game), 'utf8'));
const played = records.map((record) => crossings(versions.find(({ level }) => levelHash(level) === record.level_hash)!.level, record));

test('ogni partita racconta quattro o cinque passaggi, non solo gli errori', () => {
  assert.equal(played.length, 7);
  assert.ok(played.every((rows) => rows.length >= 4 && rows.length <= 5));
  assert.ok(played.every((rows) => new Set(rows.map(({ row }) => row)).size === rows.length), 'di ogni fila conta il primo passaggio');
});

test('chi prende gli spuntoni ha margine zero, chi li passa atterra entro il tetto', () => {
  const all = played.flat();
  assert.equal(all.filter(({ end }) => end === 'spuntoni').length, 4, 'i quattro presi saltando della ricerca 005');
  for (const { margin, end } of all) assert.ok(end === 'spuntoni' ? margin <= 0 : margin > 0 && margin < 2.3, `${end} ${margin}`);
});
