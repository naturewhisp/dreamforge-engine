/**
 * Lo standard delle regole di un progetto (ADR-036). Non dice quali regole avere: quelle dipendono dal mestiere. Dice da
 * dove possono nascere, quanto possono pesare, come si scrivono e quante se ne reggono. Il testo per chi le scrive è in
 * `docs/10_regole_di_progetto.md`; qui c'è la parte che una macchina può controllare.
 */
import { readFileSync } from 'node:fs';
import { loadRules, type Measures, type Rule, type RuleSet } from './rules.ts';

/** Le domande a cui rispondere prima di scrivere la prima regola. Senza risposte, le regole nascono dal nulla. */
export const QUESTIONS: Record<string, string> = {
  goal: 'Che cosa deve riuscire a fare, e per chi?',
  never: 'Che cosa non deve succedere mai?',
  judge: 'Chi o che cosa dice se è venuto bene?',
  baseline: 'Qual è la risposta banale, quella da battere?',
  conditions: 'In quali condizioni si userà, e che cosa si percepisce in ciascuna?',
  measurable: 'Che cosa si misura da soli, e che cosa si sa soltanto chiedendo?',
  known: 'Che cosa sappiamo già da progetti simili, e quanto ci somigliano?',
  reversible: 'Quali scelte si possono rimettere com’erano, e quali no?',
};
/** Oltre queste, anche i modelli migliori cominciano a dimenticarne [F57]. */
export const PER_ROLE = 5;
const WORDS = 25;
const SHORT = 12;
const ALIKE = 0.6;
const ORIGINS = ['decisione', 'difetto', 'persone', 'gara', 'fonte'];
const VAGUE = /(?<!\p{L})(adeguat[aoie]|appropriat[aoie]|opportun[aoie]|ragionevol[ei]|sufficient[ei]|buon[aoie]?|bell[aoie]|giust[aoie]|veloc[ei]|facil[ei]|se necessario|se possibile|il più possibile|ecc|e così via)(?!\p{L})/iu;

export type Example = (name: string) => Measures | null;
export interface Problem { id: string; message: string }

export function checkStandard(file: string, { knobs, example }: { knobs: readonly string[]; example: Example }): Problem[] {
  const { charter = {}, rules, retired = [], shared = false } = JSON.parse(readFileSync(file, 'utf8')) as RuleSet;
  const problems: Problem[] = [];
  const say = (id: string, message: string) => { problems.push({ id, message }); };
  try {
    loadRules(file, knobs);
  } catch (error) {
    say('insieme', (error as Error).message);
  }
  if (!shared) for (const [name, question] of Object.entries(QUESTIONS)) {
    const answer = charter[name]?.trim() ?? '';
    if (answer === '') say(name, `manca la risposta: ${question}`);
    else if (answer.length < SHORT) say(name, `risposta troppo breve per ricavarne qualcosa: ${question}`);
  }
  for (const rule of rules) {
    birth(rule, shared, say);
    wording(rule, say);
    limits(rule, example, say);
    const back = retired.find(({ id }) => id === rule.id);
    if (back) say(rule.id, `era stata ritirata: ${back.because}. Se ci sono prove nuove, serve un nome nuovo`);
  }
  together(rules, say);
  return problems;
}
type Say = (id: string, message: string) => void;

/** La provenienza decide il peso: quello che dice una persona è un'ipotesi, quello che ha deciso chi ha voluto il progetto no. */
function birth({ id, origin, kind, state, confirmed_by = [], examples, helped = [] }: Rule, shared: boolean, say: Say): void {
  if (!origin) say(id, `manca \`origin\`: ${ORIGINS.join(', ')}`);
  else if (!ORIGINS.includes(origin)) say(id, `provenienza sconosciuta «${origin}»; quelle possibili sono ${ORIGINS.join(', ')}`);
  if (kind === 'manopola' && origin !== 'gara' && origin !== 'decisione') say(id, 'una manopola nasce da una gara o da una decisione, non da un’impressione');
  const settled = origin === 'decisione' || (origin === 'difetto' && examples !== undefined) || confirmed_by.length > 0;
  if (state === 'confermata' && !settled) say(id, 'è data per confermata da una prova sola, quella da cui è nata: scrivi in `confirmed_by` che cosa l’ha confermata dopo, o torna a «ipotesi»');
  if (shared && helped.length < 2) say(id, 'per valere in un insieme comune deve aver aiutato almeno due progetti, elencati in `helped`');
}

function wording({ id, says, refuted_if, limit }: Rule, say: Say): void {
  const words = says.split(/\s+/).filter((word) => word !== '');
  if (words.length > WORDS) say(id, `${words.length} parole, al massimo ${WORDS}: chi la segue deve poterla tenere a mente`);
  if (says.split(/[.;](?:\s|$)/).filter((part) => part.trim() !== '').length > 1) say(id, 'dice più di una cosa: se ne viene smentita una, non si sa quale tenere. Falla diventare due regole');
  const vague = limit ? null : says.match(VAGUE);
  if (vague) say(id, `«${vague[0]}» si può intendere in tanti modi: di’ che cosa si vede, o dai un limite misurabile`);
  if (refuted_if.split(/\s+/).length < 4) say(id, 'la smentita è troppo vaga: scrivi che cosa si vedrebbe se la regola fosse sbagliata');
}

/** `P2`: un controllo vale se ferma un caso sbagliato e lascia passare uno giusto. */
function limits({ id, kind, limit, examples }: Rule, example: Example, say: Say): void {
  if (!limit) return;
  if (!examples) {
    if (kind === 'vincolo') say(id, 'a un vincolo servono due esempi, uno che lo viola e uno che lo rispetta');
    return;
  }
  for (const [name, breaks] of [[examples.bad, true], [examples.good, false]] as const) {
    const value = example(name)?.[limit.measure];
    if (value === undefined) { say(id, `l’esempio «${name}» non esiste, o non ha la misura ${limit.measure}`); continue; }
    const broken = value < (limit.min ?? -Infinity) || value > (limit.max ?? Infinity);
    if (broken !== breaks) say(id, `«${name}» dovrebbe ${breaks ? 'violarla e invece passa' : 'rispettarla e invece no'} (${limit.measure} ${Math.round(value * 100) / 100})`);
  }
}

const bag = (text: string): Set<string> => new Set(text.toLowerCase().match(/\p{L}{4,}/gu) ?? []);
function together(rules: Rule[], say: Say): void {
  const told = rules.filter(({ kind }) => kind !== 'manopola');
  const roles = [...new Set(told.flatMap((rule) => rule.for ?? []))];
  for (const role of roles.length > 0 ? roles : ['tutti']) {
    const count = told.filter((rule) => !rule.for || rule.for.includes(role)).length;
    if (count > PER_ROLE) say(role, `${count} regole da tenere a mente, al massimo ${PER_ROLE}: unisci, ritira, o lascia controllare alla macchina quelle misurabili (\`for\` vuoto)`);
  }
  rules.forEach((rule, at) => {
    for (const other of rules.slice(at + 1)) {
      if (rule.id === other.id) say(rule.id, 'compare due volte');
      if (rule.knob && rule.knob.name === other.knob?.name) say(other.id, `gira la stessa manopola di ${rule.id}`);
      if (rule.limit && rule.limit.measure === other.limit?.measure && Math.max(rule.limit.min ?? -Infinity, other.limit.min ?? -Infinity) > Math.min(rule.limit.max ?? Infinity, other.limit.max ?? Infinity))
        say(rule.id, `non si può rispettare insieme a ${other.id}: chiedono valori opposti di ${rule.limit.measure}`);
      const [a, b] = [bag(rule.says), bag(other.says)];
      const shared = [...a].filter((word) => b.has(word)).length;
      if (shared / Math.max(1, a.size + b.size - shared) >= ALIKE) say(other.id, `somiglia molto a ${rule.id}: forse è la stessa regola`);
    }
  });
}
