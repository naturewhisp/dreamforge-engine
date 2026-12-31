/** Tutto il materiale di un progetto, trovato dov'è: la plancia non copia e non sposta niente. */
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, extname, join, sep } from 'node:path';

export type MaterialKind = 'video' | 'audio' | 'documento';
export interface Material { id: string; kind: MaterialKind; title: string; group: string; path: string; /** Il nome del file, per seguire i rimandi tra documenti. */ file: string; at: string; bytes: number }
export interface Play { id: string; label: string; at: string | null; seconds: number; finished: boolean; falls: number }
export interface Shelf { folder: string; group: string; /** Solo i file qui dentro, senza scendere. */ flat?: boolean }

const KINDS: Record<string, MaterialKind> = { '.mp4': 'video', '.webm': 'video', '.mp3': 'audio', '.ogg': 'audio', '.md': 'documento' };
const SKIP = new Set(['node_modules', 'dist', '.git', 'snapshots']);
const ORDER: MaterialKind[] = ['video', 'audio', 'documento'];
const TICKS = 60;

function* files(folder: string, flat = false): Generator<string> {
  if (!existsSync(folder)) return;
  for (const entry of readdirSync(folder, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    if (entry.isDirectory()) { if (!flat && !SKIP.has(entry.name)) yield* files(join(folder, entry.name)); }
    else if (entry.isFile()) yield join(folder, entry.name);
  }
}

const named = (path: string, kind: MaterialKind): string =>
  (kind === 'documento' ? /^# (.+)$/m.exec(readFileSync(path, 'utf8'))?.[1]?.trim() : undefined) ?? basename(path, extname(path)).replaceAll('_', ' ');

interface Saved { record: { record_id: string; outcome: { status: string; ticks: number; deaths: number } }; label?: string; saved_at?: string }
const playOf = ({ record: { record_id, outcome }, label = '', saved_at }: Saved): Play =>
  ({ id: record_id, label, at: saved_at ?? null, seconds: Math.round(outcome.ticks / TICKS * 10) / 10, finished: outcome.status === 'completed', falls: outcome.deaths });

/** Le partite salvate: archivi con una partita per riga. */
function playsIn(folder: string): Play[] {
  const plays = new Map<string, Play>();
  for (const path of files(folder, true)) {
    if (extname(path) !== '.jsonl') continue;
    for (const line of readFileSync(path, 'utf8').split('\n').filter((text) => text.trim() !== '')) {
      const { data } = JSON.parse(line) as { data?: Saved };
      if (data?.record?.outcome) plays.set(data.record.record_id, playOf(data));
    }
  }
  return [...plays.values()].sort((a, b) => (b.at ?? '').localeCompare(a.at ?? ''));
}

export function readLibrary(shelves: Shelf[]): { items: Material[]; plays: Play[]; game: string | null } {
  const items = new Map<string, Material>();
  for (const { folder, group, flat } of shelves) for (const path of files(folder, flat)) {
    const kind = KINDS[extname(path).toLowerCase()];
    if (!kind || items.has(path)) continue;
    const { mtime, size } = statSync(path);
    items.set(path, { id: `${createHash('sha256').update(path.split(sep).join('/')).digest('hex').slice(0, 12)}${extname(path).toLowerCase()}`, kind, title: named(path, kind), group, path, file: basename(path), at: mtime.toISOString(), bytes: size });
  }
  const game = shelves.map(({ folder }) => join(folder, 'dist')).find((folder) => existsSync(join(folder, 'index.html'))) ?? null;
  return {
    items: [...items.values()].sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || (a.kind === 'documento' ? 0 : b.at.localeCompare(a.at))),
    plays: shelves.flatMap(({ folder }) => playsIn(join(folder, 'playtests'))), game,
  };
}
