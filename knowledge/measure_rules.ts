/**
 * Misura la ricerca nella memoria in due modi, per nome: `solo parole` e `con i concetti`. Usa le domande della messa a
 * punto: quelle riservate si consumerebbero a guardarle ogni volta. Uso: `node knowledge/measure_rules.ts knowledge <nome>`.
 */
import { readFileSync } from 'node:fs';
import { openLibrary } from './library.ts';

const MODES: Record<string, boolean> = { 'solo parole': false, 'con i concetti': true };
const mode = MODES[process.argv[3] ?? ''];
if (mode === undefined) process.exit(1);
const started = performance.now();
const { library, sections } = openLibrary();
const rebuild_s = (performance.now() - started) / 1000;
const { tuning } = JSON.parse(readFileSync(new URL('../benchmarks/knowledge/questions.json', import.meta.url), 'utf8')) as { tuning: { ask: string; answers: string[] }[] };
const matches = (id: string, answers: string[]) => answers.some((answer) => new RegExp(`^${answer}`).test(id));
// Gli altri progetti possono non esserci su questo computer: una risposta che non è in biblioteca non si può trovare.
const answerable = tuning.filter(({ answers }) => sections.some(({ id }) => matches(id, answers)));
// Quanto in alto sta la risposta, non solo se c'è: 1 al primo posto, un sesto al sesto, zero più giù. Le domande sono poche,
// e contare solo i sì e i no farebbe decidere tutto a una risposta che passa dal settimo posto al sesto.
const height = (useConcepts: boolean): number => answerable.reduce((sum, { ask, answers }) => {
  const place = library.search({ text: ask, limit: 6 }, { useConcepts }).findIndex(({ id }) => matches(id, answers));
  return sum + (place < 0 ? 0 : 1 / (place + 1));
}, 0) / answerable.length;
// Il confronto è con la risposta banale, non con un numero fisso: quello cambierebbe a ogni documento aggiunto.
console.log(JSON.stringify({ higher_than_words: Math.round((height(mode) - height(false)) * 1000) / 1000, answerable: answerable.length, rebuild_s }));
