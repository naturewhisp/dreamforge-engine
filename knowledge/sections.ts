/**
 * Divide i documenti Markdown in sezioni. Una sezione è l'unità che si cerca e si legge: abbastanza
 * piccola per il contesto di un modello locale, abbastanza grande per avere senso da sola.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

export interface Section {
  /** `progetto:percorso#titolo`: non cambia finché non cambia il titolo. */
  id: string;
  project: string;
  path: string;
  /** I titoli dall'inizio del documento a qui. */
  trail: string[];
  /** Che tipo di documento è: dice quanto ci si può fidare. */
  kind: Kind;
  /** Stato dichiarato nel testo, per le decisioni. */
  status: string | null;
  line: number;
  text: string;
}
export type Kind = 'decisione' | 'lezione' | 'ricerca' | 'risultati' | 'regole' | 'prompt' | 'esperimento' | 'progetto';

const SKIP = new Set(['node_modules', '.git', 'dist', 'build', 'runs', 'third_party']);
/** I titoli più profondi restano dentro la sezione che li contiene. */
const DEPTH = 3;

const slug = (title: string): string => title.toLowerCase().normalize('NFD').replace(/[̀-ͯ`]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80);

function kindOf(path: string, title: string): Kind {
  if (/prompt/i.test(path)) return 'prompt';
  if (/experiments?\//i.test(path)) return 'esperimento';
  if (/(^|\/)(lezioni|lessons)\//i.test(path)) return 'lezione';
  if (/(^|\/)adr/i.test(path) || /^ADR-\d/.test(title)) return 'decisione';
  if (/research|ricerc/i.test(path)) return 'ricerca';
  if (/risultati|playtests|evidence|listening|results|review|progress/i.test(path)) return 'risultati';
  if (/AGENTS|rules|contratt|contract/i.test(path)) return 'regole';
  return 'progetto';
}

export function splitMarkdown(project: string, path: string, source: string): Section[] {
  const sections: Section[] = [];
  const used = new Map<string, number>();
  const trail: string[] = [];
  let body: string[] = [];
  let [line, fenced] = [1, false];
  const close = (): void => {
    const text = body.join('\n').trim();
    body = [];
    if (text === '') return;
    const titles = trail.filter(Boolean);
    const name = slug(titles.at(-1) ?? '') || 'inizio';
    const seen = used.get(name) ?? 0;
    used.set(name, seen + 1);
    const status = /^\s*[-*]?\s*\*\*(?:Stato|Status)[^:*]*:?\*\*:?\s*\**([^\n.;(]{2,60})/m.exec(text)?.[1]?.replace(/\*+/g, '').trim() ?? null;
    sections.push({ id: `${project}:${path}#${name}${seen > 0 ? `-${seen + 1}` : ''}`, project, path, trail: titles, kind: kindOf(path, titles.at(-1) ?? ''), status, line, text });
  };
  source.split(/\r?\n/).forEach((row, index) => {
    if (/^\s*(```|~~~)/.test(row)) fenced = !fenced;
    const heading = fenced ? null : /^(#{1,6})\s+(.+?)\s*#*$/.exec(row);
    if (!heading || heading[1]!.length > DEPTH) return void body.push(row);
    close();
    trail.length = heading[1]!.length - 1;
    trail[heading[1]!.length - 1] = heading[2]!;
    line = index + 1;
  });
  close();
  return sections;
}

export function markdownFiles(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) return SKIP.has(entry.name) ? [] : markdownFiles(path);
    return entry.isFile() && /\.md$/i.test(entry.name) ? [path] : [];
  }).sort();
}

export const readFolder = (project: string, root: string): Section[] =>
  markdownFiles(root).flatMap((file) => splitMarkdown(project, relative(root, file).split(sep).join('/'), readFileSync(file, 'utf8')));
