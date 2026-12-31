import assert from 'node:assert/strict';
import { test } from 'node:test';
import { archiveDocuments, type ArchivedPlay, type PlayRecord } from '@dreamforge/engine-web';
import { readPlays } from '../play_files.ts';

const record = (id: string, steps: number): PlayRecord => ({
  schema_version: '0.1', record_id: id, level_id: 'level_x', level_hash: 'sha256:0', rules_version: '0.2.0',
  inputs: Array.from({ length: steps }, (_, step): PlayRecord['inputs'][number] => [0, 1, step % 2, 1]),
  outcome: { status: 'completed', ticks: steps, deaths: 0, collected: [] },
});
const archived = (id: string, steps: number): ArchivedPlay => ({ record: record(id, steps), label: 'Con te', recap: 'riga', saved_at: '2026-12-30T16:00:00.000Z', screen: { width: 1, height: 1, touch: true } });
/** Come l'archivio della pagina si scarica: un documento per riga. */
const lines = (...plays: ArchivedPlay[]) => plays.flatMap(archiveDocuments).map(({ path, data }) => JSON.stringify({ notice: 'dati', id: path.split('/')[1], data, version: 1 })).join('\n');

test('si leggono il file salvato da una partita e l’archivio scaricato, anche con una riga sola', () => {
  const read = (text: string) => { const { records, incomplete } = readPlays(text); return { records, incomplete }; };
  assert.deepEqual(read(JSON.stringify(record('a', 3))), { records: [record('a', 3)], incomplete: [] });
  assert.deepEqual(read(JSON.stringify({ play_id: 'appunti', record: record('a', 3) }, null, 2)), { records: [record('a', 3)], incomplete: [] });
  assert.deepEqual(read(lines(archived('a', 3))), { records: [record('a', 3)], incomplete: [] });
  assert.deepEqual(read(`${lines(archived('a', 3), archived('b', 20_000))}\n`), { records: [record('a', 3), record('b', 20_000)], incomplete: [] });
  assert.deepEqual(readPlays(lines(archived('a', 3))).plays.map(({ record: { record_id } }) => record_id), ['a'], 'dell’archivio si tiene anche ciò che sta intorno ai comandi');
  assert.deepEqual(readPlays(lines(archived('b', 20_000)).split('\n').slice(1).join('\n')).incomplete, ['b']);
});
