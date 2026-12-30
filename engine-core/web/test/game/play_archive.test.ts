import assert from 'node:assert/strict';
import { test } from 'node:test';
import { archiveDocuments, playsFromArchive, type ArchivedPlay } from '../../src/game/play_archive.ts';
import type { PlayRecord } from '../../src/game/play_record.ts';

/** Una partita in cui il comando cambia a ogni passo, come con la leva sul telefono. */
const play = (steps: number, id = 'play_a'): ArchivedPlay => {
  const inputs = Array.from({ length: steps }, (_, step): PlayRecord['inputs'][number] => [-0.01 * (step % 100), 0.99, step % 2, 1]);
  const record: PlayRecord = { schema_version: '0.1', record_id: id, level_id: 'level_x', level_hash: 'sha256:0', rules_version: '0.2.0', inputs, outcome: { status: 'completed', ticks: steps, deaths: 0, collected: [] } };
  return { record, label: 'Con te', recap: 'Con te: lanterna', saved_at: '2026-12-30T16:00:00.000Z', screen: { width: 390, height: 844, touch: true } };
};

test('una partita breve sta in un documento, dieci minuti di leva si dividono, e tutto torna uguale', () => {
  assert.equal(archiveDocuments(play(600)).length, 1);
  const long = play(60 * 600);
  const documents = archiveDocuments(long);
  assert.ok(documents.length > 1);
  for (const { path, data } of documents) {
    assert.match(path, /^plays\/[A-Za-z0-9_.-]+$/);
    assert.ok(Buffer.byteLength(JSON.stringify(data)) < 200 * 1024, 'il limite della piattaforma è 256 kB');
  }
  assert.equal(documents.at(-1)!.path, 'plays/play_a', 'il documento principale si scrive per ultimo: se c’è, la partita è completa');
  const stored = [...documents, ...archiveDocuments(play(10, 'play_b'))].reverse().map(({ data }) => data);
  const { plays, incomplete } = playsFromArchive(stored);
  assert.deepEqual(incomplete, []);
  assert.deepEqual(plays.sort((a, b) => a.record.record_id.localeCompare(b.record.record_id)), [long, play(10, 'play_b')]);
});

test('una partita a cui manca una parte si segnala, e quello che non è una partita non passa', () => {
  const [first, ...rest] = archiveDocuments(play(60 * 600)).map(({ data }) => data);
  assert.deepEqual(playsFromArchive(rest), { plays: [], incomplete: ['play_a'] });
  assert.deepEqual(playsFromArchive([first]), { plays: [], incomplete: ['play_a'] }, 'senza il documento principale');
  assert.deepEqual(playsFromArchive([{ saluto: 'ciao' }, null, 3]), { plays: [], incomplete: [] });
});
