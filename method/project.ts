/**
 * Un progetto, visto dal metodo: di che strumenti si fida per giudicare, e che prove ha raccolto finora (ADR-035).
 *
 * Il metodo non sa che cosa si costruisce. Ogni progetto lo dichiara in `method.json` e scrive le prove in un diario, una
 * riga per dato. Tradurre le cose del proprio mestiere in queste righe è compito del progetto, non di questa cartella.
 */
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Comparison, orderBet, placesBet, probabilityBet, rateBet, Watch, type Verdict } from './evidence.ts';

/**
 * Le forme che può prendere una prova, qualunque sia il mestiere:
 * - `dove`: lo strumento dà un peso a ogni posto, poi succede in alcuni posti;
 * - `ordine`: mette in fila delle cose, e qualcuno di esterno le mette in fila a sua volta;
 * - `quota`: ci azzecca più spesso di `threshold`?
 * - `confronto`: due modi di fare la stessa cosa, e la differenza tra i risultati (positiva se vince lo strumento);
 * - `probabilità`: dice quanto è probabile un fatto, e la frequenza solita è nota;
 * - `regola`: non ammette eccezioni.
 */
const BETS = ['dove', 'ordine', 'quota', 'confronto', 'probabilità', 'regola'] as const;
export type Bet = (typeof BETS)[number];

export interface Instrument {
  id: string;
  name: string;
  bet: Bet;
  /** La risposta banale da battere, a parole. */
  against: string;
  unit: [one: string, many: string];
  /** Chi viene corretto cambia versione: le prove di prima non valgono più, e convincere costa di più. */
  version: number;
  threshold?: number;
  /** Che cosa ne segue, stato per stato. Deciso prima di vedere i dati. */
  then: Record<Verdict, string>;
}

export type Evidence = { instrument: string; /** Da dove viene: la stessa fonte non conta due volte. */ source: string; version?: number } & (
  | { places: Record<string, number>; happened: string[] }
  | { guess: Record<string, number>; truth: Record<string, number> }
  | { right: boolean; said?: string }
  | { difference: number }
  | { said: number; usual: number; happened: boolean }
  | { ok: boolean }
);

/** Due modi di lavorare che gareggiano. `run` è il comando che fa una partenza e scrive un numero. */
export interface Race {
  id: string;
  name: string;
  run: string[];
  current: object;
  challenger: object;
  /** Che cosa significa il numero. Se manca, più alto è meglio. */
  better?: 'più alto' | 'più basso';
  first_seed?: number;
  /** Per esempio «vinta il 30 dicembre, adottata». Una gara chiusa resta come memoria. */
  closed?: string;
}
export interface Project {
  folder: string;
  project: string;
  evidence: string;
  instruments: Instrument[];
  races: Race[];
  /** I parametri del metodo che il mestiere sa girare: solo questi possono comparire nelle regole. */
  knobs: string[];
  /** Il comando che misura un esempio. Riceve la cartella e il nome, e scrive le misure in JSON. */
  measure?: string[];
  /** Il comando che traduce le cose del progetto in righe del diario. Riceve la cartella e i file da leggere. */
  collect?: string[];
}

const NEEDS: Record<Bet, string[]> = { dove: ['places', 'happened'], ordine: ['guess', 'truth'], quota: ['right'], confronto: ['difference'], probabilità: ['said', 'usual', 'happened'], regola: ['ok'] };

export function openProject(folder: string): Project {
  const file = join(folder, 'method.json');
  if (!existsSync(file)) throw new Error(`manca ${file}: un progetto dichiara lì i propri strumenti`);
  const { project, evidence = 'evidence.jsonl', instruments = [], races = [], knobs = [], measure, collect } = JSON.parse(readFileSync(file, 'utf8')) as Partial<Project>;
  if (!project) throw new Error(`${file}: manca il nome del progetto`);
  const wrong = (id: string, message: string): never => { throw new Error(`${file}, ${id}: ${message}`); };
  const seen = new Set<string>();
  for (const { id, bet, version, threshold, then, unit } of instruments) {
    if (seen.has(id)) wrong(id, 'compare due volte');
    seen.add(id);
    if (!BETS.includes(bet)) wrong(id, `tipo di prova sconosciuto «${bet}»; quelli possibili sono ${BETS.join(', ')}`);
    if (bet === 'quota' && !(threshold! > 0 && threshold! < 1)) wrong(id, 'a una quota serve `threshold`, tra 0 e 1');
    if (!(version > 0)) wrong(id, 'serve `version`, a partire da 1');
    if (!Array.isArray(unit) || unit.length !== 2) wrong(id, 'serve `unit`, singolare e plurale');
    for (const state of ['in prova', 'convalidato', 'smentito', 'peggiorato'] as const) if (!then?.[state]) wrong(id, `manca che cosa succede quando è «${state}»`);
  }
  return { folder, project, evidence, instruments, races, knobs, ...(measure ? { measure } : {}), ...(collect ? { collect } : {}) };
}

const lines = (file: string): Evidence[] => (existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter((line) => line.trim() !== '').map((line) => JSON.parse(line) as Evidence) : []);
const key = ({ instrument, source, version = 1 }: Evidence): string => JSON.stringify([instrument, version, source]);

/** Aggiunge al diario le prove che non ci sono ancora, e dice quante erano nuove: raccogliere due volte non fa danni. */
/** Dice se una prova è già nel diario, per la versione attuale dello strumento: chi raccoglie può non rifarne il lavoro. */
export function knownEvidence(folder: string): (instrument: string, source: string) => boolean {
  const { evidence, instruments } = openProject(folder);
  const versions = new Map(instruments.map(({ id, version }) => [id, version]));
  const known = new Set(lines(join(folder, evidence)).map(key));
  return (instrument, source) => known.has(key({ instrument, source, version: versions.get(instrument) ?? 1 } as Evidence));
}

export function appendEvidence(folder: string, evidence: Evidence[]): number {
  const file = join(folder, openProject(folder).evidence);
  const known = new Set(lines(file).map(key));
  const fresh = evidence.filter((one) => { const name = key(one); return !known.has(name) && known.add(name); });
  if (fresh.length > 0) appendFileSync(file, fresh.map((one) => `${JSON.stringify(one)}\n`).join(''));
  return fresh.length;
}

export interface Reading extends Omit<Instrument, 'then'> {
  state: Verdict;
  data: number;
  /** Quanti altri dati servono, se va avanti così. */
  left: number | null;
  capital: number;
  rival: number;
  then: string;
}

export function readings({ folder, evidence, instruments }: Project): Reading[] {
  const file = join(folder, evidence);
  const all = lines(file);
  return instruments.map((instrument) => {
    const { id, bet, version, threshold, then } = instrument;
    const watch = new Watch(version);
    const comparison = new Comparison();
    let [broken, count] = [false, 0];
    all.forEach((one, at) => {
      if (one.instrument !== id || (one.version ?? 1) !== version) return;
      const missing = NEEDS[bet].filter((field) => !(field in one));
      if (missing.length > 0) throw new Error(`${file}, riga ${at + 1} (${id}): a una prova di tipo «${bet}» mancano ${missing.join(', ')}`);
      count++;
      if ('ok' in one) broken ||= !one.ok;
      else watch.add(...stakes(one, threshold ?? 0.5, comparison));
    });
    const state: Verdict = bet !== 'regola' ? watch.state : broken ? 'smentito' : count > 0 ? 'convalidato' : 'in prova';
    return { ...instrument, state, data: count, left: bet === 'regola' ? null : watch.left, capital: watch.capital, rival: watch.rival, then: then[state] };
  });
}

/** Quanto vale il dato per chi crede allo strumento, e per chi crede alla risposta banale. */
function stakes(one: Evidence, threshold: number, comparison: Comparison): [number, number] {
  if ('right' in one) return [rateBet(one.right, threshold, 'sopra'), rateBet(one.right, threshold, 'sotto')];
  if ('difference' in one) { const { bet, against } = comparison.add(one.difference); return [bet, against]; }
  const forward = single(one);
  return [forward, 1 / forward];
}
function single(one: Evidence): number {
  if ('usual' in one) return probabilityBet(one.said, one.usual, one.happened);
  if ('places' in one) {
    const names = Object.keys(one.places);
    return placesBet(Object.values(one.places), one.happened.map((name) => names.indexOf(name)).filter((index) => index >= 0));
  }
  if (!('guess' in one)) return 1;
  const names = Object.keys(one.truth).filter((name) => name in one.guess);
  return orderBet(names.map((name) => one.guess[name]!), names.map((name) => one.truth[name]!));
}
