/**
 * La memoria dello studio vista dal metodo: non è un gioco, e usa lo stesso nucleo (ADR-035). Valgono solo le domande
 * riservate: quelle usate per la messa a punto direbbero bene di uno strumento cucito su di loro.
 * Uso: `node knowledge/collect.ts knowledge`.
 */
import { readFileSync } from 'node:fs';
import { appendEvidence, type Evidence } from '../method/project.ts';
import { openLibrary } from './library.ts';

const LIMIT = 10;
const { library } = openLibrary();
const { reserved } = JSON.parse(readFileSync(new URL('../benchmarks/knowledge/questions.json', import.meta.url), 'utf8')) as { reserved: { ask: string; answers: string[] }[] };
const evidence = reserved.flatMap(({ ask, answers }): Evidence[] => {
  /** Uno se la risposta è la prima, un mezzo se è la seconda, zero se non c'è. */
  const found = (useConcepts: boolean): number => {
    const rank = library.search({ text: ask, limit: LIMIT }, { useConcepts }).findIndex(({ id }) => answers.some((answer) => new RegExp(`^${answer}`).test(id)));
    return rank < 0 ? 0 : 1 / (rank + 1);
  };
  const [words, concepts] = [found(false), found(true)];
  return [{ instrument: 'concetti', source: ask, difference: Math.round((concepts - words) * 1000) / 1000 }, { instrument: 'prime-sei', source: ask, right: concepts >= 1 / 6 }];
});
const folder = process.argv[2] ?? 'knowledge';
console.log(`${appendEvidence(folder, evidence)} prove nuove nel diario di ${folder}`);
