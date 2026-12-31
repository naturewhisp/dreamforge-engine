/**
 * Legge le partite salvate dalla pagina del gioco, o il suo archivio, le rigioca e dice dove le persone cadono o smettono,
 * accanto a ciò che prevede il giocatore simulato. Non invia nulla: lavora sui file indicati.
 * Uso: `npm run plays -- <livello o versions.json> <partita.json>...`.
 */
import { readFileSync } from 'node:fs';
import { levelHash, playtest, replayPlay, showWay, TICK_RATE, type Level, type PlayRecord } from '@dreamforge/engine-web';
import { readPlays } from './play_files.ts';

const [levelFile, ...files] = process.argv.slice(2);
if (!levelFile || files.length === 0) {
  console.error('servono: il file del livello e almeno una partita');
  process.exit(2);
}
const read = (path: string) => JSON.parse(readFileSync(path, 'utf8'));
const content = read(levelFile);
const levels = new Map((Array.isArray(content) ? content.map(({ level }) => level as Level) : [content as Level]).map((level) => [levelHash(level), level]));

const played = new Map<string, { record: PlayRecord; falls: (string | null)[] }[]>();
let refused = 0;
const records: [name: string, record: PlayRecord][] = [];
for (const file of files) {
  const { records: found, incomplete } = readPlays(readFileSync(file, 'utf8'));
  records.push(...found.map((record): [string, PlayRecord] => [found.length === 1 ? file : record.record_id, record]));
  refused += incomplete.length;
  for (const id of incomplete) console.log(`${id}: RIFIUTATA, manca una parte dei comandi`);
}
for (const [name, record] of records) {
  const level = levels.get(record.level_hash);
  const { problem, falls, left_at } = level ? replayPlay(level, record) : { problem: 'il livello non è tra quelli indicati', falls: [], left_at: null };
  if (problem) {
    refused++;
    console.log(`${name}: RIFIUTATA, ${problem}`);
    continue;
  }
  const { status, ticks, deaths, collected } = record.outcome;
  console.log(`${name}: ${record.level_id}, ${status === 'completed' ? 'finita' : `interrotta su ${left_at}`} in ${(ticks / TICK_RATE).toFixed(1)} s, ${deaths} cadute, ${collected.length} monete`);
  played.set(record.level_hash, [...(played.get(record.level_hash) ?? []), { record, falls: falls.map(({ after }) => after) }]);
}

for (const [hash, plays] of played) {
  const { edges } = playtest(levels.get(hash)!, { seed: 99, trials: 60, show: showWay });
  const completed = plays.filter(({ record }) => record.outcome.status === 'completed').length;
  console.log(`\n${plays[0]!.record.level_id}: ${plays.length} partite, ${completed} finite`);
  const falls = plays.flatMap((play) => play.falls);
  for (const { from, to, success_rate } of edges) {
    const count = falls.filter((after) => after === from).length;
    console.log(`  ${from} -> ${to}: ${count} cadute di persone; il simulato sbaglia ${Math.round((1 - success_rate) * 100)} volte su 100`);
  }
}
process.exitCode = refused > 0 ? 1 : 0;
