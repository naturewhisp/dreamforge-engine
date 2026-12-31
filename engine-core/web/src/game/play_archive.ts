/**
 * Come una partita sta nell'archivio della pagina. Un documento può pesare al massimo 256 kB: con la leva del
 * telefono il comando cambia a ogni passo, e una partita di più di quattro minuti non ci sta. Si divide,
 * perché le partite lunghe sono di chi fatica, cioè quelle da cui si impara di più.
 * Gira anche nel browser: niente moduli di Node.
 */
import type { Gaze } from './gaze_log.ts';
import type { PlayRecord } from './play_record.ts';

export interface ArchivedPlay {
  record: PlayRecord;
  /** Il nome della versione, come lo vede chi gioca. */
  label: string;
  /** Il riepilogo mostrato a fine partita. */
  recap: string;
  saved_at: string;
  /** Il telefono in verticale mostra molta meno strada: serve a capire una mira sbagliata. */
  screen: { width: number; height: number; touch: boolean };
  /** Dove si guardava. Manca nelle partite più vecchie. */
  gaze?: Gaze;
  /** La prova di cui fa parte e a che punto della scaletta, se la partita conta. */
  trial?: { trial_id: string; turn: number };
}
/** Un pezzo di comandi di una partita lunga. */
interface Part { play_id: string; part: number; inputs: PlayRecord['inputs'] }
/** Il documento principale tiene l'ultimo pezzo, e dice quanti altri ce ne sono. */
interface Main extends ArchivedPlay { parts: number }

/** Comandi per documento: al massimo una ventina di byte ciascuno. */
const PER_DOCUMENT = 8000;

/** I documenti da scrivere, in ordine. Il principale è l'ultimo: se c'è, la partita è completa. */
export function archiveDocuments(play: ArchivedPlay): { path: string; data: object }[] {
  const { inputs, record_id } = play.record;
  const parts = Math.max(0, Math.ceil(inputs.length / PER_DOCUMENT) - 1);
  const slice = (part: number) => inputs.slice(part * PER_DOCUMENT, (part + 1) * PER_DOCUMENT);
  const main: Main = { ...play, record: { ...play.record, inputs: slice(parts) }, parts };
  return [
    ...Array.from({ length: parts }, (_, part) => ({ path: `plays/${record_id}.${part}`, data: { play_id: record_id, part, inputs: slice(part) } satisfies Part })),
    { path: `plays/${record_id}`, data: main },
  ];
}

/** Ricompone le partite da tutti i documenti dell'archivio, in qualunque ordine. Se sono valide lo decide `replayPlay`. */
export function playsFromArchive(documents: unknown[]): { plays: ArchivedPlay[]; incomplete: string[] } {
  const objects = documents.filter((data) => typeof data === 'object' && data !== null);
  const pieces = objects.filter((data): data is Part => 'play_id' in data && 'part' in data && 'inputs' in data);
  const mains = objects.filter((data): data is Main => 'record' in data && 'parts' in data);
  const plays: ArchivedPlay[] = [];
  const incomplete = new Set(pieces.map(({ play_id }) => play_id));
  for (const { parts, ...play } of mains) {
    const id = play.record.record_id;
    const found = pieces.filter(({ play_id }) => play_id === id).sort((a, b) => a.part - b.part);
    if (found.length === parts && found.every(({ part }, index) => part === index)) {
      plays.push({ ...play, record: { ...play.record, inputs: [...found.flatMap(({ inputs }) => inputs), ...play.record.inputs] } });
      incomplete.delete(id);
    } else incomplete.add(id);
  }
  return { plays, incomplete: [...incomplete] };
}
