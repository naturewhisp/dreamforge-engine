/**
 * Prova E2: la regola `P1` riconosce una lezione che serve? Lo spargimento dei voti tra una partenza e l'altra è
 * quello vero, misurato da E1; il valore delle lezioni è inventato, quindi noto.
 * Uso: `node tools/spikes/method/promotion.ts <file di E1>...`.
 */
import { readFileSync } from 'node:fs';

interface Run { rule: string; seed: number; believed: number; true_total: number }
const runs = process.argv.slice(2).map((file) => JSON.parse(readFileSync(file, 'utf8')) as Run);
let state = 99;
const random = (): number => { state = (state + 0x6d2b79f5) >>> 0; let t = Math.imul(state ^ (state >>> 15), 1 | state); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32; };
const normal = (sd: number): number => sd * Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
const mean = (values: number[]): number => values.reduce((sum, value) => sum + value, 0) / values.length;
const deviation = (values: number[]): number => Math.sqrt(values.reduce((sum, value) => sum + (value - mean(values)) ** 2, 0) / (values.length - 1));
const percent = (value: number): string => `${String(Math.round(value * 100)).padStart(3)}%`;

const rules = [...new Set(runs.map(({ rule }) => rule))];
const by = (rule: string) => new Map(runs.filter((run) => run.rule === rule).map((run) => [run.seed, run.true_total]));
const spread = Math.sqrt(mean(rules.map((rule) => deviation([...by(rule).values()]) ** 2)));
console.log(`Voto vero tra partenze diverse: deviazione standard ${spread.toFixed(4)} (${rules.map((rule) => `${rule} ${deviation([...by(rule).values()]).toFixed(3)}`).join(', ')})`);
/** Quanto somigliano due configurazioni quando partono dallo stesso seme: se poco, abbinarle non serve. */
const correlation = (a: number[], b: number[]) => mean(a.map((value, i) => (value - mean(a)) * (b[i]! - mean(b)))) / (deviation(a) * deviation(b)) * a.length / (a.length - 1);
for (const other of rules.slice(1)) {
  const [x, y] = [by(rules[0]!), by(other)];
  const shared = [...x.keys()].filter((seed) => y.has(seed));
  if (shared.length > 3) console.log(`  stesso seme, ${rules[0]} e ${other}: correlazione ${correlation(shared.map((s) => x.get(s)!), shared.map((s) => y.get(s)!)).toFixed(2)}`);
}

const T: Record<number, number> = { 3: 2.13, 5: 1.86, 10: 1.73, 20: 1.69, 40: 1.66 };
const REPEATS = 10_000;
console.log('Quante volte una lezione viene promossa (P1 com\'è scritta / confronto tra medie che si stringe con le prove)');
for (const worth of [-0.02, 0, 0.01, 0.02, 0.04]) {
  const row = [3, 5, 10, 20, 40].map((starts) => {
    let [today, sharper] = [0, 0];
    for (let i = 0; i < REPEATS; i++) {
      const sample = (extra: number) => Array.from({ length: starts }, () => normal(spread) + extra);
      const [now, next, hiddenNow, hiddenNext] = [sample(0), sample(worth), sample(0), sample(worth)];
      const noise = 2 * deviation(now);
      if (mean(next) - mean(now) > noise && mean(hiddenNext) - mean(hiddenNow) > -2 * deviation(hiddenNow)) today++;
      // Welch: la soglia è l'errore della differenza tra le medie, non lo spargimento di una partenza sola.
      const error = Math.sqrt((deviation(now) ** 2 + deviation(next) ** 2) / starts);
      const hidden = Math.sqrt((deviation(hiddenNow) ** 2 + deviation(hiddenNext) ** 2) / starts);
      if (mean(next) - mean(now) > T[starts]! * error && mean(hiddenNext) - mean(hiddenNow) > -T[starts]! * hidden) sharper++;
    }
    return `${starts} partenze ${percent(today / REPEATS)}/${percent(sharper / REPEATS)}`;
  });
  console.log(`  vale ${worth >= 0 ? '+' : ''}${worth}: ${row.join('   ')}`);
}
