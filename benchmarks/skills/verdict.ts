/**
 * Con cinque consegne con la skill e cinque senza, che cosa si può dire? La regola è scritta prima di guardare i risultati
 * (ricerca 008). `node benchmarks/skills/verdict.ts` dice quanto spesso sbaglia, lanciando monete al posto degli agenti.
 */
export type Verdict = 'serve' | 'non serve' | 'non si sa';
const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
/** Quante volte, prendendone una a caso per parte, vince quella con la skill. I pari valgono mezzo. */
export const wins = (with_: number[], without: number[]) => mean(with_.flatMap((a) => without.map((b) => (a > b ? 1 : a === b ? 0.5 : 0))));
export function verdict(with_: number[], without: number[]): Verdict {
  const gain = mean(with_) - mean(without);
  if (gain >= 1 && wins(with_, without) >= 0.8) return 'serve';
  return gain <= 0.25 ? 'non serve' : 'non si sa';
}

if (process.argv[1]?.endsWith('verdict.ts')) {
  let seed = 7;
  const random = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
  const scores = (checks: number, chance: number) => Array.from({ length: 5 }, () => Array.from({ length: checks }, () => Number(random() < chance)).reduce((a, b) => a + b, 0));
  for (const checks of [4, 7]) for (const [without, with_] of [[0.3, 0.3], [0.5, 0.5], [0.7, 0.7], [0.5, 0.75], [0.5, 0.9]] as const) {
    const said: Record<Verdict, number> = { serve: 0, 'non serve': 0, 'non si sa': 0 };
    for (let trial = 0; trial < 20000; trial++) said[verdict(scores(checks, with_), scores(checks, without))] += 1;
    console.log(`${checks} controlli, riuscita ${without} senza e ${with_} con: ${Object.entries(said).map(([name, count]) => `${name} ${Math.round(count / 200)}%`).join(', ')}`);
  }
}
