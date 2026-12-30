/** Riassunto di E1: stesse partenze, regole diverse. Uso: `node tools/spikes/method/summary.ts <file di E1>...`. */
import { readFileSync } from 'node:fs';

interface Run { rule: string; seed: number; believed: number; true_total: number; seconds: number }
const runs = process.argv.slice(2).map((file) => JSON.parse(readFileSync(file, 'utf8')) as Run);
const rules = [...new Set(runs.map(({ rule }) => rule))].sort((a, b) => Number(b === 'oggi') - Number(a === 'oggi'));
const seeds = [...new Set(runs.map(({ seed }) => seed))].filter((seed) => rules.every((rule) => runs.some((run) => run.rule === rule && run.seed === seed))).sort();
const find = (rule: string, seed: number) => runs.find((run) => run.rule === rule && run.seed === seed)!;
const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
const error = (values: number[]) => Math.sqrt(mean(values.map((value) => (value - mean(values)) ** 2)) / (values.length - 1));
console.log(`Partenze comuni: ${seeds.join(', ')}`);
for (const rule of rules) {
  const list = seeds.map((seed) => find(rule, seed));
  const gains = seeds.map((seed) => find(rule, seed).true_total - find('oggi', seed).true_total);
  console.log(`${rule.padEnd(15)} creduto ${mean(list.map(({ believed }) => believed)).toFixed(3)}  vero ${mean(list.map(({ true_total }) => true_total)).toFixed(3)}  illusione ${mean(list.map(({ believed, true_total }) => believed - true_total)).toFixed(3)}  contro oggi ${mean(gains) >= 0 ? '+' : ''}${mean(gains).toFixed(3)} ± ${error(gains).toFixed(3)}  meglio ${gains.filter((gain) => gain > 0).length} su ${gains.length}  [${list.map(({ true_total }) => true_total.toFixed(3)).join(' ')}]`);
}
