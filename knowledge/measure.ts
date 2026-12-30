/** Quanto spesso la risposta giusta è tra i primi risultati. Uso: `npm run knowledge:measure [-- --reserved]`. */
import { readFileSync } from 'node:fs';
import { openLibrary } from './library.ts';

const { library, sections } = openLibrary();
const set = process.argv.includes('--reserved') ? 'reserved' : 'tuning';
const questions = (JSON.parse(readFileSync(new URL('../benchmarks/knowledge/questions.json', import.meta.url), 'utf8')) as Record<string, { ask: string; answers: string[] }[]>)[set]!;
for (const useConcepts of [false, true]) {
  const places = questions.map(({ ask, answers }) => {
    const rank = library.search({ text: ask, limit: 10 }, { useConcepts }).findIndex(({ id }) => answers.some((answer) => new RegExp(`^${answer}`).test(id)));
    if (process.argv.includes('--list')) console.log(`${useConcepts ? 'con' : 'senza'} concetti  ${rank < 0 ? ' -' : String(rank + 1).padStart(2)}  ${ask}`);
    return rank < 0 ? Infinity : rank + 1;
  });
  const within = (limit: number) => places.filter((place) => place <= limit).length;
  console.log(`${set}, ${useConcepts ? 'con i concetti' : 'solo parole   '}: prima ${within(1)}/${questions.length}, tra le prime tre ${within(3)}, tra le prime sei ${within(6)}`);
}
console.log(`${sections.length} sezioni, ${sections.reduce((sum, { text }) => sum + text.split(/\s+/).length, 0)} parole`);
