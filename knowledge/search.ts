/**
 * La memoria dello studio: cerca nelle sezioni dei documenti di tutti i progetti. Le parole contano
 * più dei calcoli: ricerca per testo, titoli che pesano di più e un vocabolario di concetti che fa
 * incontrare chi scrive «vicolo cieco» e chi scrive «vie d'uscita» (ADR-028).
 */
import { DatabaseSync } from 'node:sqlite';
import type { Kind, Section } from './sections.ts';

export type Concepts = Record<string, { label: string; words: string[] }>;
export interface Hit { id: string; trail: string[]; kind: Kind; status: string | null; concepts: string[]; words: number; excerpt: string }
export interface Query { text: string; project?: string | undefined; concept?: string | undefined; kind?: Kind | undefined; limit?: number | undefined }

const STOP = new Set('a ad al allo alla ai agli alle anche c che chi ci come con cosa cui da dal dallo dalla dai dalle dei degli del dello della delle di do dove e è ed era fa faccio fare fra gli ha hanno ho i il in io la le lo loro ma mi modo ne nel nella nelle nei no noi non o ogni per perché piu più po può possiamo poi qual quale quali quando quanto quanta quello quella questo questa se sei senza si sia sono su sul sulla sulle suo sua tra tu un una uno va viene serve deve and for how of or the to what when which with is are'.split(' '));
/** Tipi di documento da cui conviene partire: una decisione vale più di un appunto di lavoro. */
const TRUST: Record<Kind, number> = { decisione: 1.25, lezione: 1.2, regole: 1.15, progetto: 1.1, ricerca: 1, risultati: 0.9, esperimento: 0.6, prompt: 0.5 };
const EXCERPT = 260;
/** Quanto vale un sinonimo rispetto a una parola scritta da chi chiede. */
const SYNONYMS = 0.35;

const plain = (text: string): string => text.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’`]/g, "'");
const tokens = (text: string): string[] => plain(text).match(/[a-z0-9]+/g) ?? [];
/** In italiano la fine della parola cambia: si cerca per radice. */
const stem = (word: string): string => (word.length > 5 ? `"${word.replace(/[aeio]{1,2}$/, '')}"*` : `"${word}"`);
const phrase = (words: string): string => { const list = tokens(words); return list.length > 1 ? `"${list.join(' ')}"` : stem(list[0]!); };

export class Library {
  private readonly db = new DatabaseSync(':memory:');
  private readonly sections: Map<string, Section>;
  private readonly concepts: Concepts;
  private readonly tags = new Map<string, string[]>();

  constructor(sections: Section[], concepts: Concepts) {
    this.concepts = concepts;
    this.sections = new Map(sections.map((section) => [section.id, section]));
    this.db.exec(`CREATE VIRTUAL TABLE pages USING fts5(id UNINDEXED, title, trail, concepts, body, tokenize = "unicode61 remove_diacritics 2")`);
    const patterns = Object.entries(concepts).map(([name, { words }]) => ({ name, match: new RegExp(`\\b(${words.map((word) => plain(word).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})\\b`, 'g') }));
    const insert = this.db.prepare('INSERT INTO pages VALUES (?, ?, ?, ?, ?)');
    this.db.exec('BEGIN');
    for (const { id, trail, text, path } of sections) {
      const [title, body] = [plain(trail.at(-1) ?? ''), plain(text)];
      // Un concetto appartiene alla sezione se è nel titolo o se torna più volte nel testo.
      const found = patterns.map(({ name, match }) => ({ name, weight: 4 * (title.match(match)?.length ?? 0) + (body.match(match)?.length ?? 0) })).filter(({ weight }) => weight >= 2).sort((a, b) => b.weight - a.weight).slice(0, 5).map(({ name }) => name);
      this.tags.set(id, found);
      insert.run(id, trail.at(-1) ?? '', `${trail.slice(0, -1).join(' ')} ${path.replace(/[/_.-]/g, ' ')}`, found.map((name) => `concetto${name.replace(/-/g, '')}`).join(' '), text);
    }
    this.db.exec('COMMIT');
  }

  /** I concetti che una domanda tocca, anche se usa altre parole. */
  recognise(text: string): string[] {
    const asked = ` ${tokens(text).join(' ')} `;
    return Object.entries(this.concepts).filter(([, { words }]) => words.some((word) => {
      const list = tokens(word);
      return list.length > 1 ? asked.includes(` ${list.join(' ')} `) : list[0]!.length > 5 ? asked.includes(` ${list[0]!.replace(/[aeio]{1,2}$/, '')}`) : asked.includes(` ${list[0]} `);
    })).map(([name]) => name);
  }

  search({ text, project, concept, kind, limit = 6 }: Query, { useConcepts = true } = {}): Hit[] {
    const words = [...new Set(tokens(text))].filter((word) => word.length > 1 && !STOP.has(word)).map(stem);
    const touched = useConcepts ? [...new Set([...this.recognise(text), ...(concept ? [concept] : [])])] : [];
    const synonyms = touched.flatMap((name) => this.concepts[name]?.words.map(phrase) ?? []);
    // Le parole di chi chiede contano per intero, i sinonimi in parte: servono a trovare, non a scegliere.
    const found = new Map<string, { id: string; score: number; excerpt: string }>();
    for (const [terms, weight] of [[words, 1], [[...synonyms, ...touched.map((name) => `concepts:concetto${name.replace(/-/g, '')}`)], SYNONYMS]] as const) {
      if (terms.length === 0) continue;
      for (const { id, score, excerpt } of this.db.prepare('SELECT id, bm25(pages, 0, 6, 2, 5, 1) AS score, snippet(pages, 4, \'\', \'\', \' … \', 40) AS excerpt FROM pages WHERE pages MATCH ? ORDER BY score LIMIT 600').all([...new Set(terms)].join(' OR ')) as { id: string; score: number; excerpt: string }[]) {
        const row = found.get(id) ?? { id, score: 0, excerpt };
        row.score += weight * score;
        found.set(id, row);
      }
    }
    const rows = [...found.values()];
    return rows.map((row) => ({ ...row, section: this.sections.get(row.id)! }))
      .filter(({ id, section }) => (!project || section.project === project) && (!kind || section.kind === kind) && (!concept || this.tags.get(id)!.includes(concept)))
      // bm25 è negativo: più basso è meglio.
      .map((row) => ({ ...row, score: row.score * TRUST[row.section.kind] * (/sostituit|supersed|superat/i.test(row.section.status ?? '') ? 0.6 : 1) }))
      .sort((a, b) => a.score - b.score).slice(0, limit)
      .map(({ id, excerpt, section }) => ({ id, trail: section.trail, kind: section.kind, status: section.status, concepts: this.tags.get(id)!, words: section.text.split(/\s+/).length, excerpt: excerpt.replace(/\s+/g, ' ').slice(0, EXCERPT) }));
  }

  /** Una sezione intera, a pagine: alcune sono lunghissime. */
  read(id: string, page = 1, size = 700): { section: Section; page: number; pages: number; text: string } | null {
    const section = this.sections.get(id);
    if (!section) return null;
    const words = section.text.split(/(?<=\s)/);
    const pages = Math.max(1, Math.ceil(words.length / size));
    const at = Math.min(Math.max(1, page), pages);
    return { section, page: at, pages, text: words.slice((at - 1) * size, at * size).join('') };
  }

  /** L'indice di un documento o di un progetto: solo titoli e indirizzi. */
  outline(prefix: string): { id: string; title: string; words: number }[] {
    return [...this.sections.values()].filter(({ id }) => id.startsWith(prefix)).map(({ id, trail, text }) => ({ id, title: trail.at(-1) ?? '', words: text.split(/\s+/).length }));
  }

  /** Di che cosa si parla, e in quanti punti di ogni progetto. */
  overview(): { concept: string; label: string; projects: Record<string, number> }[] {
    return Object.entries(this.concepts).map(([concept, { label }]) => {
      const projects: Record<string, number> = {};
      for (const [id, tags] of this.tags) if (tags.includes(concept)) { const { project } = this.sections.get(id)!; projects[project] = (projects[project] ?? 0) + 1; }
      return { concept, label, projects };
    });
  }
}
