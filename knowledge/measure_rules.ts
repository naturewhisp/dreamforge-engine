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
const { library } = openLibrary();
const rebuild_s = (performance.now() - started) / 1000;
const { tuning } = JSON.parse(readFileSync(new URL('../benchmarks/knowledge/questions.json', import.meta.url), 'utf8')) as { tuning: { ask: string; answers: string[] }[] };
const found_in_six = tuning.filter(({ ask, answers }) => library.search({ text: ask, limit: 6 }, { useConcepts: mode }).some(({ id }) => answers.some((answer) => new RegExp(`^${answer}`).test(id)))).length;
console.log(JSON.stringify({ found_in_six, rebuild_s }));
