/** Legge le partite da un file: quello che la pagina fa scaricare, o il suo archivio intero, un documento per riga. */
import { playsFromArchive, type ArchivedPlay, type PlayRecord } from '@dreamforge/engine-web';

export function readPlays(text: string): { records: PlayRecord[]; plays: ArchivedPlay[]; incomplete: string[] } {
  let values: unknown[];
  try {
    values = [JSON.parse(text)];
  } catch {
    values = text.split('\n').filter((line) => line.trim() !== '').map((line) => JSON.parse(line));
  }
  const has = (value: unknown, key: string) => typeof value === 'object' && value !== null && key in value;
  const { plays, incomplete } = playsFromArchive(values.filter((value) => has(value, 'data')).map((value) => (value as { data: unknown }).data));
  // Nelle cartelle `playtests/` la partita sta accanto agli appunti su chi l'ha giocata.
  const single = values.filter((value) => !has(value, 'data')).map((value) => (has(value, 'record') ? (value as { record: unknown }).record : value));
  return { records: [...single as PlayRecord[], ...plays.map(({ record }) => record)], plays, incomplete };
}
