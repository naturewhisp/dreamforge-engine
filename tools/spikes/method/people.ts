/**
 * Prove E3, E4 ed E5: persone, previsioni e lezioni simulate. I parametri sono inventati: contano le
 * conclusioni che reggono in tutto l'intervallo provato. Uso: `node tools/spikes/method/people.ts`.
 */
let state = 20261230;
const random = (): number => {
  state = (state + 0x6d2b79f5) >>> 0;
  let t = Math.imul(state ^ (state >>> 15), 1 | state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
};
const normal = (sd = 1, mean = 0): number => mean + sd * Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
const mean = (values: number[]): number => values.reduce((sum, value) => sum + value, 0) / values.length;
const percent = (value: number): string => `${Math.round(value * 100)}%`;
const rate = (times: number, run: () => boolean): number => { let hits = 0; for (let i = 0; i < times; i++) if (run()) hits++; return hits / times; };
const vote = (value: number): number => Math.max(1, Math.min(5, Math.round(value)));
const REPEATS = 20_000;

/** Una persona: quanto è generosa, che cosa preferisce in ogni livello, quanto oscilla da una volta all'altra. */
interface World { generosity: number; taste: number; mood: number }
const WORLDS: Record<string, World> = {
  'persone simili, voti stabili': { generosity: 0.4, taste: 0.3, mood: 0.3 },
  'caso medio': { generosity: 0.6, taste: 0.5, mood: 0.5 },
  'gusti molto diversi': { generosity: 0.8, taste: 0.9, mood: 0.6 },
};
/** Quanto piace davvero, prima di trasformarlo in un voto da 1 a 5. */
const feelings = (levels: number[], { generosity, taste, mood }: World): number[] => {
  const own = normal(generosity);
  return levels.map((level) => level + own + normal(taste) + normal(mood));
};
const answers = (levels: number[], world: World): number[] => feelings(levels, world).map(vote);
/** La classifica: 2 punti alla preferita, 1 alla seconda. Non ha pareggi e non dipende da quanto si è generosi. */
const ranks = (values: number[]): number[] => values.map((value) => values.filter((other) => other < value).length);

console.log('E3. Scegliere la migliore tra tre versioni (voti / classifica)');
/** A parità di voti si tira a sorte tra le prime: è ciò che succede quando si sceglie «a sensazione». */
const best = (totals: number[]): number => { const top = Math.max(...totals); const ties = totals.flatMap((value, index) => (value === top ? [index] : [])); return ties[Math.floor(random() * ties.length)]!; };
for (const [name, world] of Object.entries(WORLDS)) for (const gap of [0.5, 1]) {
  const row = [1, 3, 5, 8, 12, 20].map((people) => {
    const hits = rate(REPEATS, () => {
      const totals = [0, 0, 0];
      for (let person = 0; person < people; person++) answers([3.5, 3.5, 3.5 + gap], world).forEach((value, index) => { totals[index]! += value; });
      return best(totals) === 2;
    });
    const ranked = rate(REPEATS, () => {
      const totals = [0, 0, 0];
      for (let person = 0; person < people; person++) ranks(feelings([3.5, 3.5, 3.5 + gap], world)).forEach((value, index) => { totals[index]! += value; });
      return best(totals) === 2;
    });
    return `${people}p ${percent(hits)}/${percent(ranked)}`;
  });
  console.log(`  ${name}, differenza ${gap}: ${row.join('  ')}`);
}
console.log('  Una persona che dà 5 a una e 4 alle altre due, come nel pilota 002: quanto spesso la preferita è davvero migliore?');
for (const [name, world] of Object.entries(WORLDS)) {
  let [seen, right, better] = [0, 0, 0];
  for (let i = 0; i < 400_000; i++) {
    const levels = [0, 1, 2].map(() => normal(0.5, 3.7));
    const given = answers(levels, world);
    const sorted = [...given].sort();
    if (sorted[2]! - sorted[1]! !== 1 || sorted[0] !== sorted[1]) continue;
    seen++;
    const chosen = given.indexOf(sorted[2]!);
    if (levels[chosen] === Math.max(...levels)) right++;
    if (levels[chosen]! > mean(levels)) better++;
  }
  console.log(`    ${name}: è la migliore ${percent(right / seen)}, sopra la media delle tre ${percent(better / seen)}`);
}

console.log('\nE4. Un previsore «batte la risposta banale»? Errore assoluto medio più basso di chi ripete il voto medio già noto');
/** `skill`: quanta parte della differenza vera tra i livelli il previsore conosce. Zero: tira a indovinare. */
const forecaster = (skill: number, spread: number) => (level: number, center: number): number => center + skill * (level - center) + normal(spread * Math.sqrt(1 - skill * skill) + 0.05);
const contest = (skill: number, levels: number, people: number, world: World, margin: boolean): boolean => {
  const center = normal(0.4, 3.6);
  const predict = forecaster(skill, 0.5);
  // Quanto il previsore guadagna sulla risposta banale, livello per livello.
  const known = Math.round(center + normal(0.3));
  const gains: number[] = [];
  const real = Array.from({ length: levels }, () => normal(0.6, center));
  const guesses = real.map((level) => predict(level, center));
  const perLevel = real.map(() => [] as number[]);
  for (let person = 0; person < people; person++) answers(real, world).forEach((value, index) => { perLevel[index]!.push(Math.abs(value - known) - Math.abs(value - guesses[index]!)); });
  for (const values of perLevel) gains.push(mean(values));
  if (!margin) return mean(gains) > 0;
  if (gains.length < 6) return false;
  const deviation = Math.sqrt(mean(gains.map((gain) => (gain - mean(gains)) ** 2)) * gains.length / (gains.length - 1));
  // Limite inferiore del guadagno, al 97,5% una volta tenuto conto di quanti livelli ci sono.
  const t = { 6: 2.57, 8: 2.36, 10: 2.26, 12: 2.2, 20: 2.09, 30: 2.05 }[gains.length] ?? 2;
  return mean(gains) > (t * deviation) / Math.sqrt(gains.length);
};
for (const [skill, name] of [[0, 'previsore inutile'], [0.5, 'sa qualcosa'], [0.85, 'bravo']] as const) {
  for (const [levels, people] of [[3, 1], [3, 5], [12, 5], [30, 5]] as const) {
    const today = rate(REPEATS, () => contest(skill, levels, people, WORLDS['caso medio']!, false));
    const strict = rate(REPEATS, () => contest(skill, levels, people, WORLDS['caso medio']!, true));
    const any = 1 - (1 - today) ** 11;
    console.log(`  ${name}, ${levels} livelli, ${people} persone: promosso ${percent(today)}${skill === 0 ? ` (in almeno una di 11 dimensioni ${percent(any)})` : ''}; con margine ${percent(strict)}`);
  }
}

console.log('\nE4b. Un altro esame: chi prevede ordina i livelli come le persone? Correlazione con i voti, tolta la generosità di ognuno; soglia al 5%');
const CRITICAL: Record<number, number> = { 3: 0.988, 6: 0.729, 8: 0.621, 12: 0.497, 20: 0.378, 30: 0.306 };
const correlation = (a: number[], b: number[]): number => {
  const [x, y] = [mean(a), mean(b)];
  const [sx, sy] = [a, b].map((values, i) => Math.sqrt(values.reduce((sum, value) => sum + (value - [x, y][i]!) ** 2, 0))) as [number, number];
  return sx * sy === 0 ? 0 : a.reduce((sum, value, i) => sum + (value - x) * (b[i]! - y), 0) / (sx * sy);
};
for (const [name, world] of Object.entries(WORLDS)) for (const [skill, who] of [[0, 'inutile'], [0.5, 'sa qualcosa'], [0.85, 'bravo']] as const) {
  const row = ([[3, 5], [6, 5], [12, 1], [12, 5], [20, 5], [30, 5]] as const).map(([levels, people]) => {
    const passed = rate(4000, () => {
      const real = Array.from({ length: levels }, () => normal(0.6, 3.6));
      const guesses = real.map((level) => forecaster(skill, 0.5)(level, 3.6));
      const totals = real.map(() => 0);
      for (let person = 0; person < people; person++) answers(real, world).forEach((value, index) => { totals[index]! += value; });
      return correlation(guesses, totals) > CRITICAL[levels]!;
    });
    return `${levels}l×${people}p ${percent(passed)}`;
  });
  console.log(`  ${name}, ${who.padEnd(11)} ${row.join('  ')}`);
}

console.log('\nE5. Venti giochi di fila: che cosa conviene fare con una lezione appena vista?');
/**
 * Ogni gioco propone tre lezioni nuove. Una su `truth` è vera e vale +1 in ogni gioco seguente; una falsa costa
 * `harm`. Quando si usa una lezione, dal gioco si vede se ha aiutato, ma il segnale è incerto (`clarity`).
 */
type Policy = 'subito' | 'subito, poi si ritira' | 'dopo una conferma' | 'dopo due conferme' | 'dopo una, poi si ritira';
const lessons = (policy: Policy, truth: number, harm: number, clarity: number) => {
  const known: { real: boolean; score: number; active: boolean }[] = [];
  const value: number[] = [];
  let [active10, false10] = [0, 0];
  for (let game = 1; game <= 20; game++) {
    const active = known.filter((lesson) => lesson.active);
    value.push(active.reduce((sum, { real }) => sum + (real ? 1 : -harm), 0));
    if (game === 11) [active10, false10] = [active.length, active.filter(({ real }) => !real).length];
    // Più lezioni si usano insieme, meno si capisce di chi è il merito.
    const right = 0.5 + (clarity - 0.5) / Math.sqrt(Math.max(1, active.length / 2));
    const waiting = policy.startsWith('dopo');
    if (policy.includes('ritira')) for (const lesson of active) { lesson.score += (random() < right) === lesson.real ? 1 : -1; if (lesson.score <= -2) lesson.active = false; }
    // Una lezione in attesa si prova da sola, con e senza: si vede meglio. Al primo esito contrario si scarta.
    if (waiting) for (const lesson of known) if (!lesson.active && lesson.score >= 0) {
      lesson.score = (random() < clarity) === lesson.real ? lesson.score + 1 : -9;
      if (lesson.score >= (policy === 'dopo due conferme' ? 2 : 1)) [lesson.active, lesson.score] = [true, 0];
    }
    for (let i = 0; i < 3; i++) known.push({ real: random() < truth, score: 0, active: !waiting });
  }
  return { early: mean(value.slice(1, 5)), late: mean(value.slice(15)), wrong: active10 === 0 ? 0 : false10 / active10 };
};
for (const [truth, harm, clarity] of [[0.9, 1, 0.75], [0.75, 1, 0.75], [0.6, 1, 0.75], [0.6, 0.5, 0.65], [0.4, 1, 0.75], [0.4, 0.5, 0.65], [0.25, 1, 0.75]] as const) {
  console.log(`  vere ${percent(truth)}, una falsa costa ${harm}, segnale giusto ${percent(clarity)}`);
  for (const policy of ['subito', 'subito, poi si ritira', 'dopo una conferma', 'dopo due conferme', 'dopo una, poi si ritira'] as const) {
    const runs = Array.from({ length: 3000 }, () => lessons(policy, truth, harm, clarity));
    console.log(`    ${policy.padEnd(30)} primi giochi ${mean(runs.map(({ early }) => early)).toFixed(1).padStart(5)}  ultimi ${mean(runs.map(({ late }) => late)).toFixed(1).padStart(5)}  false tra le attive dopo 10 giochi ${percent(mean(runs.map(({ wrong }) => wrong)))}`);
  }
}
