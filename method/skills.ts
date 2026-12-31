/**
 * Le skill di un progetto (ADR-045). Una skill insegna come si fa una cosa: è un consiglio, e chi lavora può non seguirlo.
 * Ciò che non deve succedere lo impedisce il kernel. Qui si controlla ciò che una macchina può controllare: da dove viene
 * una skill, se è cambiata senza dirlo, se è scritta nel formato comune, e se resta in uso avendo dimostrato di servire.
 * Che il consiglio sia buono lo dice solo una prova con e senza.
 */
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import type { Problem } from './standard.ts';

export interface Skill {
  name: string;
  /** Per chi è: un ruolo, o chi sviluppa. */
  for: string[];
  origin: 'nostra' | 'terzi';
  /** Solo per quelle di altri. `version` è un commit intero: un ramo o un'etichetta possono cambiare. */
  source?: { url: string; version: string; licence: string };
  /** Chi l'ha letta tutta prima di usarla. Serve per quelle di altri, e si rifà a ogni cambiamento. */
  read?: { by: string; on: string; found: string };
  version: number;
  /** Impronta di tutto ciò che c'è nella cartella. */
  hash: string;
  state: 'in prova' | 'in uso';
  /** Quale errore osservato la rende utile, e che cosa si vedrebbe se non servisse. */
  because: string;
  refuted_if: string;
  confirmed_by?: string[];
}
export interface Registry {
  /** Dove stanno le cartelle delle skill, rispetto al registro. */
  folder: string;
  skills: Skill[];
  retired?: { name: string; because: string }[];
}

/** Con quattro o più il guadagno crolla [F70]. */
export const PER_ROLE = 3;
/** Valore iniziale. Le skill «complete» hanno peggiorato i risultati [F70]. */
export const MOST_WORDS = 500;
const HARMLESS = /(^|\/)LICEN[CS]E$|\.(md|txt|json|ya?ml|png|jpe?g)$/i;
/** Spazi di larghezza zero, marcatori di direzione, etichette Unicode: si leggono solo con una macchina. */
const HIDDEN = /[\u00AD\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF\u{E0000}-\u{E007F}]/u;

const filesOf = (folder: string): string[] => readdirSync(folder, { recursive: true, withFileTypes: true })
  .filter((entry) => !entry.isDirectory()).map((entry) => relative(folder, join(entry.parentPath, entry.name)).replaceAll('\\', '/')).sort();

export function fingerprint(folder: string): string {
  const hash = createHash('sha256');
  // `latin1` tiene ogni byte: così a capo di Windows e di Unix valgono uguale, e le immagini restano intere.
  for (const file of filesOf(folder)) hash.update(`${file}\0${readFileSync(join(folder, file), 'latin1').replaceAll('\r\n', '\n')}\0`, 'latin1');
  return hash.digest('hex').slice(0, 16);
}

/** L'intestazione del formato comune: chiavi semplici, e testi su più righe con `>` o `|`. */
function heading(text: string): Record<string, string> | null {
  const block = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(text)?.[1];
  if (block === undefined) return null;
  const fields: Record<string, string> = {};
  let last = '';
  for (const line of block.split(/\r?\n/)) {
    const field = /^([A-Za-z][\w-]*):\s*(.*)$/.exec(line);
    if (field) fields[last = field[1]!] = /^[>|][+-]?$/.test(field[2]!) ? '' : field[2]!.replace(/^(["'])(.*)\1$/, '$2');
    else if (last !== '') fields[last] = `${fields[last]} ${line.trim()}`.trim();
  }
  return fields;
}

export function checkSkills(file: string, { commands }: { commands: readonly string[] }): Problem[] {
  const { folder, skills, retired = [] } = JSON.parse(readFileSync(file, 'utf8')) as Registry;
  const home = join(dirname(file), folder);
  const problems: Problem[] = [];
  const say = (id: string, message: string) => { problems.push({ id, message }); };
  const found = existsSync(home) ? readdirSync(home, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map(({ name }) => name) : [];
  for (const name of found) if (!skills.some((skill) => skill.name === name)) say(name, 'non è nel registro: nessuno sa da dove viene');
  for (const skill of skills) {
    const back = retired.find(({ name }) => name === skill.name);
    if (back) say(skill.name, `era stata ritirata: ${back.because}. Se ci sono prove nuove, serve un nome nuovo`);
    worth(skill, say);
    const place = join(home, skill.name);
    if (!existsSync(join(place, 'SKILL.md'))) { say(skill.name, `è nel registro, ma ${folder}/${skill.name}/SKILL.md non c’è`); continue; }
    origin(skill, place, say);
    if (fingerprint(place) !== skill.hash) say(skill.name, `è cambiata dopo la registrazione: rileggila, poi \`npm run skills -- --accept ${skill.name}\``);
    writing(skill.name, place, commands, say);
  }
  for (const role of new Set(skills.flatMap((skill) => skill.for))) {
    const count = skills.filter((skill) => skill.for.includes(role)).length;
    if (count > PER_ROLE) say(role, `${count} skill, al massimo ${PER_ROLE}: unisci, ritira, o dividi il lavoro`);
  }
  return problems;
}
type Say = (id: string, message: string) => void;

function worth({ name, state, refuted_if, because, confirmed_by = [] }: Skill, say: Say): void {
  if (!because?.trim()) say(name, 'manca `because`: quale errore osservato la rende utile?');
  if ((refuted_if ?? '').split(/\s+/).length < 4) say(name, 'la smentita è troppo vaga: scrivi che cosa si vedrebbe se la skill non servisse');
  if (state === 'in uso' && confirmed_by.length === 0) say(name, 'è in uso senza prove: scrivi in `confirmed_by` quale confronto con e senza ha vinto, o torna a «in prova»');
}

function origin({ name, origin: from, source, read }: Skill, place: string, say: Say): void {
  if (from !== 'terzi') return;
  if (!source?.url || !source.licence || !source.version) say(name, 'viene da fuori: in `source` servono indirizzo, commit e licenza');
  else if (!/^[0-9a-f]{40}$/.test(source.version)) say(name, `«${source.version}» può cambiare: serve il commit intero, 40 caratteri`);
  if (!read?.by || !read.on || !read.found) say(name, 'viene da fuori e nessuno l’ha letta: scrivi in `read` chi, quando e che cosa ha trovato');
  for (const file of filesOf(place)) if (!HARMLESS.test(file)) say(name, `contiene ${file}: di quelle altrui si prende il testo, non i programmi`);
}

function writing(name: string, place: string, commands: readonly string[], say: Say): void {
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(name) || name.length > 64) say(name, 'il nome ha solo minuscole, cifre e trattini singoli, al massimo 64');
  const text = readFileSync(join(place, 'SKILL.md'), 'utf8');
  const fields = heading(text);
  if (!fields) { say(name, 'manca l’intestazione con `name` e `description`'); return; }
  const { name: called, description = '' } = fields;
  if (called !== name) say(name, `nell’intestazione si chiama «${called ?? ''}»: deve essere il nome della cartella`);
  if (!/\b(quando|prima di|when)\b/i.test(description)) say(name, 'la descrizione deve dire quando usarla: è l’unica cosa che si legge prima di scegliere');
  if (description.length > 1024) say(name, `descrizione di ${description.length} caratteri, al massimo 1024`);
  if (fields['allowed-tools'] !== undefined) say(name, 'chiede permessi con `allowed-tools`: i permessi li dà chi governa, non una skill');
  const body = text.slice(text.indexOf('\n---', 3) + 4);
  const words = body.split(/\s+/).filter((word) => word !== '').length;
  if (words > MOST_WORDS) say(name, `${words} parole, al massimo ${MOST_WORDS}: sposta i dettagli in un file accanto, o dividila`);
  for (const file of filesOf(place).filter((path) => path.endsWith('.md'))) {
    const page = readFileSync(join(place, file), 'utf8');
    if (HIDDEN.test(page)) say(name, `${file} contiene caratteri invisibili: chi la legge non vede ciò che legge il modello`);
    if (page.includes('<!--')) say(name, `${file} contiene un commento nascosto: chi la legge non vede ciò che legge il modello`);
    for (const [, command] of page.matchAll(/npm run (?:-s )?([\w:-]+)/g)) if (!commands.includes(command!)) say(name, `${file} usa \`npm run ${command}\`, che non esiste`);
    for (const [, link] of page.matchAll(/\]\((?![a-z]+:|#)([^)#\s]+)[^)]*\)/g)) if (!existsSync(join(place, file, '..', link!))) say(name, `${file} rimanda a ${link}, che non c’è`);
  }
}

/** Registra un cambiamento voluto. È un'altra skill: le prove vinte da quella di prima non valgono, e va riletta. */
export function accept(file: string, name: string): Skill {
  const registry = JSON.parse(readFileSync(file, 'utf8')) as Registry;
  const skill = registry.skills.find((one) => one.name === name);
  if (!skill) throw new Error(`${name} non è nel registro: aggiungi prima la sua voce in ${file}`);
  const hash = fingerprint(join(dirname(file), registry.folder, name));
  if (hash === skill.hash) return skill;
  if (skill.hash !== '') skill.version += 1;
  Object.assign(skill, { hash, state: 'in prova' });
  delete skill.confirmed_by;
  delete skill.read;
  writeFileSync(file, `${JSON.stringify(registry, null, 2)}\n`);
  return skill;
}
