/**
 * Le regole proprie di un progetto (ADR-035). Il metodo è uguale per tutti; ciò che si è imparato facendo una cosa vale
 * per quella cosa, finché non si dimostra il contrario. Quindi sta scritto nel progetto, non nel metodo.
 *
 * Una regola è di tre tipi:
 * - `vincolo`: ferma chi non lo rispetta. Solo se è confermata: un'ipotesi non può bloccare il lavoro;
 * - `guida`: la leggono i ruoli indicati. Se ha un limite misurabile e non è rispettata, si segnala;
 * - `manopola`: dà il valore di un parametro del metodo, scelto di solito con una gara.
 *
 * Un insieme può ereditarne altri, per esempio quello del proprio genere: vince chi è più vicino al progetto. L'esame
 * (asticelle, risposte banali, casi noti) non è una manopola, quindi nessun progetto può ammorbidirlo.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

/**
 * Da dove nasce una regola. Decide quanto può pesare appena nata (`standard.ts`):
 * - `decisione`: l'ha voluta chi ha voluto il progetto;
 * - `difetto`: qualcosa è andato storto, e si sa rifarlo;
 * - `persone`: l'ha detto chi usa o prova il risultato;
 * - `gara`: ha vinto un confronto;
 * - `fonte`: viene da una ricerca o da un altro progetto.
 */
export type Origin = 'decisione' | 'difetto' | 'persone' | 'gara' | 'fonte';
export interface Limit { measure: string; min?: number; max?: number }
export interface Rule {
  id: string;
  /** La regola, in una frase che chi lavora può seguire. */
  says: string;
  kind: 'vincolo' | 'guida' | 'manopola';
  state: 'ipotesi' | 'confermata';
  /** Da dove viene, e che cosa la smentirebbe. Senza queste due cose è un dogma. */
  because: string;
  refuted_if: string;
  origin?: Origin;
  /** Le prove arrivate dopo quella da cui è nata. */
  confirmed_by?: string[];
  /** Un caso che la viola e uno che la rispetta: così si sa che il limite distingue davvero. */
  examples?: { bad: string; good: string };
  /** I progetti a cui è servita: conta solo negli insiemi comuni. */
  helped?: string[];
  /** I ruoli che la devono sapere. Se manca, tutti; se è vuoto nessuno, e la controlla solo la macchina. */
  for?: string[];
  limit?: Limit;
  knob?: { name: string; value: number | string | boolean };
}
export interface RuleSet {
  name: string;
  /** Le risposte alle sette domande di partenza (`standard.ts`). */
  charter?: Record<string, string>;
  /** Vero per l'insieme di un genere, che altri progetti ereditano. */
  shared?: boolean;
  extends?: string[];
  off?: { id: string; because: string }[];
  /** Smentite o inutili: si tengono scritte perché nessuno le riproponga. */
  retired?: { id: string; because: string }[];
  /** In ordine di importanza: chi legge ricorda meglio le prime. */
  rules: Rule[];
}
export type Measures = Record<string, number>;

export class Rules {
  readonly list: readonly (Rule & { from: string })[];
  constructor(list: (Rule & { from: string })[]) { this.list = list; }

  /** Cambia quando cambia ciò che le regole fanno, non quando si riscrive un motivo. */
  get fingerprint(): string {
    if (this.list.length === 0) return 'nessuna';
    const effects = this.list.map(({ id, kind, says, limit, knob, for: roles }) => [id, kind, kind === 'manopola' ? '' : says, limit ?? null, knob ?? null, roles ?? null]).sort();
    return createHash('sha256').update(JSON.stringify(effects)).digest('hex').slice(0, 12);
  }

  knob<T extends number | string | boolean>(name: string, usual: T): T {
    return (this.list.find(({ knob }) => knob?.name === name)?.knob!.value as T | undefined) ?? usual;
  }

  /** Ciò che un ruolo deve sapere, con scritto se è ancora un'ipotesi: chi legge la pesa diversamente. */
  guides(role: string): string[] {
    return this.list.filter(({ kind, for: roles }) => kind !== 'manopola' && (!roles || roles.includes(role))).map(({ says, state }) => (state === 'ipotesi' ? `${says} (ipotesi)` : says));
  }

  /** I vincoli non rispettati. Se si parte da qualcosa che già non li rispettava, conta solo chi peggiora. */
  violations(measures: Measures, before?: Measures): string[] {
    return this.list.filter(({ kind, limit }) => kind === 'vincolo' && limit).filter((rule) => {
      const excess = beyond(rule, measures);
      return excess > 0 && (!before || excess > beyond(rule, before) + 1e-9);
    }).map((rule) => describe(rule, measures));
  }

  /** Tutto ciò che ha un limite e non lo rispetta, guide comprese: si segnala, non blocca. */
  unmet(measures: Measures): string[] {
    return this.list.filter((rule) => rule.limit && beyond(rule, measures) > 0).map((rule) => describe(rule, measures));
  }
}
export const NO_RULES = new Rules([]);

/** Di quanto si supera il limite. */
function beyond({ id, limit }: Rule, measures: Measures): number {
  const { measure, min = -Infinity, max = Infinity } = limit!;
  const value = measures[measure];
  if (value === undefined) throw new Error(`${id}: la misura ${measure} non esiste; quelle disponibili sono ${Object.keys(measures).join(', ') || 'nessuna'}`);
  return Math.max(min - value, value - max, 0);
}
function describe({ id, says, limit }: Rule, measures: Measures): string {
  const { measure, min, max } = limit!;
  const bounds = [min === undefined ? '' : `almeno ${min}`, max === undefined ? '' : `al massimo ${max}`].filter((text) => text !== '').join(', ');
  return `${id}: ${says} (${measure} ${Math.round(measures[measure]! * 100) / 100}, ${bounds})`;
}

/** `knobs`: le manopole che chi usa le regole sa girare. Una sconosciuta è un errore, non un silenzio. */
export function loadRules(file: string, knobs: readonly string[], parents: string[] = []): Rules {
  const path = resolve(file);
  if (parents.includes(path)) throw new Error(`${file}: due insiemi di regole si ereditano a vicenda`);
  const { name, extends: inherited = [], off = [], rules } = JSON.parse(readFileSync(path, 'utf8')) as RuleSet;
  const all = new Map<string, Rule & { from: string }>();
  for (const parent of inherited) for (const rule of loadRules(join(dirname(path), parent), knobs, [...parents, path]).list) all.set(rule.id, rule);
  const wrong = (id: string, message: string): never => { throw new Error(`${file}, ${id}: ${message}`); };
  for (const { id, because } of off) {
    if (!all.has(id)) wrong(id, 'non c’è niente da spegnere con questo nome');
    if (!because) wrong(id, 'per spegnere una regola serve un motivo');
    all.delete(id);
  }
  for (const rule of rules) {
    const { id, kind, state, limit, knob } = rule;
    for (const field of ['says', 'because', 'refuted_if'] as const) if (!rule[field]) wrong(id, `manca \`${field}\``);
    if (!['vincolo', 'guida', 'manopola'].includes(kind)) wrong(id, `tipo sconosciuto «${kind}»`);
    if (!['ipotesi', 'confermata'].includes(state)) wrong(id, `stato sconosciuto «${state}»`);
    if (kind === 'vincolo' && state === 'ipotesi') wrong(id, 'un’ipotesi non può essere un vincolo: comincia come guida, e lo diventa dopo una conferma');
    if (kind === 'vincolo' && !limit) wrong(id, 'a un vincolo serve un limite misurabile');
    if (kind === 'manopola' && !knob) wrong(id, 'manca `knob`');
    if (knob && !knobs.includes(knob.name)) wrong(id, `la manopola «${knob.name}» non esiste; quelle disponibili sono ${knobs.join(', ') || 'nessuna'}`);
    all.set(id, { ...rule, from: name });
  }
  return new Rules([...all.values()]);
}
