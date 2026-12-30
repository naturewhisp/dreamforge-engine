/**
 * Prova E6: inseguire il voto automatico migliora anche il gusto? Non sappiamo qual è il gusto vero, quindi si prendono
 * **tutti** i gusti compatibili con i voti dati finora da una persona, e si guarda che cosa vale per la maggior parte.
 * Uso: `node tools/spikes/method/taste.ts <cartella del gioco> <file di E1>...`.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { evaluateLevel, TICK_RATE, type GameConcept, type Level } from '@dreamforge/engine-web';
import { compile, type Blueprint } from '../../../agent-runtime/src/blueprint.ts';

const [game, ...files] = process.argv.slice(2);
const read = (path: string) => JSON.parse(readFileSync(path, 'utf8'));
const concept: GameConcept = read(join(game!, 'concept.json'));
let state = 5;
const random = (): number => { state = (state + 0x6d2b79f5) >>> 0; let t = Math.imul(state ^ (state >>> 15), 1 | state); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32; };
const normal = (): number => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
const mean = (values: number[]): number => values.reduce((sum, value) => sum + value, 0) / values.length;

/** Ciò che chi gioca incontra, misurato dal motore. Alcune cose entrano nel voto, altre no. */
const INGREDIENTS = ['tensione media', 'picco', 'salto più lungo', 'vuoto senza ostacoli', 'ostacoli', 'moneta con ostacolo', 'sfida finale', 'monete', 'durata', 'svolte'] as const;
interface Measured { total: number; values: number[] }
function measure(level: Level): Measured | null {
  const { total, playtest } = evaluateLevel(level, concept, { seed: 4242, trials: 40 });
  if (!playtest) return null;
  const { edges, duration_s, collectibles } = playtest;
  const failures = edges.map(({ success_rate }) => 1 - success_rate);
  const obstacle = edges.map(({ mechanic }) => mechanic === 'hazard' || mechanic === 'mover');
  const times = [0, ...edges.filter((_, index) => obstacle[index]).map(({ start_tick }) => start_tick / TICK_RATE), duration_s];
  const index = (id: string) => Number(id.split('_')[1]);
  const spiked = new Set(level.rules.hazard_ids.map(index));
  return { total, values: [
    mean(failures), Math.max(...failures), Math.max(...edges.filter(({ mechanic }) => mechanic === 'jump').map(({ gap }) => gap), 0),
    Math.max(...times.slice(1).map((time, i) => time - times[i]!)), obstacle.filter(Boolean).length / edges.length,
    collectibles.filter(({ id }) => spiked.has(index(id))).length, obstacle.slice(-3).filter(Boolean).length,
    collectibles.filter(({ reachable }) => reachable).length, duration_s,
    edges.filter(({ heading: [x, z] }, i) => i > 0 && x * edges[i - 1]!.heading[0] + z * edges[i - 1]!.heading[1] < 0.9).length / edges.length,
  ] };
}

const versions = read(join(game!, 'levels/versions.json')) as { label: string; level: Level }[];
const trial = read(join(game!, 'levels/trial.json')) as { levels: { label: string; level: Level }[] };
const find = (label: string) => versions.find((version) => version.label === label)!.level;
/** I voti del responsabile, 30 dicembre: primo pilota e secondo alla cieca. */
const rated: [Level, number][] = [[find('Prima'), 1], [find('A metà'), 2], [find('Da sola'), 4], ...trial.levels.map(({ label, level }): [Level, number] => [level, { A: 4, B: 4, C: 5 }[label]!])];
const known = rated.map(([level, vote]) => ({ ...measure(level)!, vote }));

const histories = files.map(read).map(({ seed, versions }: { seed: number; versions: { blueprint: Blueprint }[] }) => ({
  seed, steps: versions.map(({ blueprint }) => measure(compile(blueprint, concept, 'level_draft'))).filter((step) => step !== null),
}));
const everything = [...known, ...histories.flatMap(({ steps }) => steps)];
const center = INGREDIENTS.map((_, i) => mean(everything.map(({ values }) => values[i]!)));
const scale = INGREDIENTS.map((_, i) => Math.sqrt(mean(everything.map(({ values }) => (values[i]! - center[i]!) ** 2))) || 1);
/** Ingredienti normalizzati, più uno per dire che anche la tensione può essere troppa o troppo poca. */
const features = ({ values }: Measured): number[] => { const z = values.map((value, i) => (value - center[i]!) / scale[i]!); return [1, ...z, z[0]! ** 2]; };

/** Pesi a caso tra quelli compatibili con i voti: regressione bayesiana, campionata con il metodo di Matheron. */
const PRIOR = [2, ...INGREDIENTS.map(() => 0.7), 0.4];
const NOISE = 0.35;
const X = known.map(features);
const gram = X.map((a, i) => X.map((b, j) => a.reduce((sum, value, k) => sum + value * b[k]! * PRIOR[k]! ** 2, 0) + (i === j ? NOISE ** 2 : 0)));
function solve(matrix: number[][], right: number[]): number[] {
  const m = matrix.map((row, i) => [...row, right[i]!]);
  for (let i = 0; i < m.length; i++) {
    const pivot = m.slice(i).reduce((top, row, k) => (Math.abs(row[i]!) > Math.abs(m[top]![i]!) ? i + k : top), i);
    [m[i], m[pivot]] = [m[pivot]!, m[i]!];
    for (let r = 0; r < m.length; r++) if (r !== i) { const f = m[r]![i]! / m[i]![i]!; for (let c = i; c <= m.length; c++) m[r]![c]! -= f * m[i]![c]!; }
  }
  return m.map((row, i) => row[m.length]! / row[i]!);
}
function taste(): number[] {
  const weights = PRIOR.map((sd, k) => (k === 0 ? 3 : 0) + sd * normal());
  const residual = known.map(({ vote }, i) => vote - X[i]!.reduce((sum, value, k) => sum + value * weights[k]!, 0) - NOISE * normal());
  const gain = solve(gram, residual);
  return weights.map((weight, k) => weight + PRIOR[k]! ** 2 * X.reduce((sum, row, i) => sum + row[k]! * gain[i]!, 0));
}
const like = (weights: number[], level: Measured): number => features(level).reduce((sum, value, k) => sum + value * weights[k]!, 0);
const correlation = (a: number[], b: number[]): number => { const [x, y] = [mean(a), mean(b)]; const top = mean(a.map((value, i) => (value - x) * (b[i]! - y))); const bottom = Math.sqrt(mean(a.map((value) => (value - x) ** 2)) * mean(b.map((value) => (value - y) ** 2))); return bottom === 0 ? 0 : top / bottom; };
const quantiles = (values: number[]): string => { const sorted = [...values].sort((a, b) => a - b); const at = (q: number) => sorted[Math.floor(q * (sorted.length - 1))]!.toFixed(2); return `${at(0.5)} (da ${at(0.1)} a ${at(0.9)})`; };

const TASTES = Array.from({ length: 4000 }, taste);
console.log(`Livelli votati: ${known.map(({ vote, total }) => `voto ${vote}, scheda ${total.toFixed(3)}`).join(' | ')}`);
console.log(`Gusti compatibili: scarto medio dai voti veri ${mean(TASTES.slice(0, 500).map((weights) => mean(known.map((level) => Math.abs(like(weights, level) - level.vote))))).toFixed(2)}`);
const part = (from: number, to: number) => TASTES.map((weights) => mean(histories.map(({ steps }) => { const slice = steps.slice(Math.floor(steps.length * from), Math.ceil(steps.length * to)); return correlation(slice.map(({ total }) => total), slice.map((step) => like(weights, step))); })));
console.log(`Legame tra voto e gusto lungo il ciclo: tutto ${quantiles(part(0, 1))}; primo terzo ${quantiles(part(0, 1 / 3))}; ultimo terzo ${quantiles(part(2 / 3, 1))}`);
const gain = (from: number, to: number) => TASTES.map((weights) => mean(histories.map(({ steps }) => like(weights, steps[Math.round((steps.length - 1) * to)]!) - like(weights, steps[Math.round((steps.length - 1) * from)]!))));
const score = (from: number, to: number) => mean(histories.map(({ steps }) => steps[Math.round((steps.length - 1) * to)]!.total - steps[Math.round((steps.length - 1) * from)]!.total));
for (const [from, to, name] of [[0, 1 / 3, 'primo terzo'], [1 / 3, 2 / 3, 'secondo terzo'], [2 / 3, 1, 'ultimo terzo']] as const) {
  const gains = gain(from, to);
  console.log(`  ${name}: scheda ${score(from, to) >= 0 ? '+' : ''}${(score(from, to) * 100).toFixed(1)} punti, gusto ${quantiles(gains)} voti; migliora per il ${Math.round(gains.filter((value) => value > 0).length / gains.length * 100)}% dei gusti`);
}
const finals = histories.map(({ steps }) => steps.at(-1)!);
const pick = finals.reduce((top, level, i) => (level.total > finals[top]!.total ? i : top), 0);
const over = (choose: (likes: number[]) => number) => TASTES.map((weights) => { const likes = finals.map((level) => like(weights, level)); return choose(likes) - mean(likes); });
console.log(`Scegliere tra ${finals.length} finalisti di partenze diverse, rispetto a uno a caso: col voto automatico ${quantiles(over((likes) => likes[pick]!))} voti; facendo scegliere a chi gioca tra i tre col voto più alto ${quantiles(over((likes) => Math.max(...[...likes.keys()].sort((a, b) => finals[b]!.total - finals[a]!.total).slice(0, 3).map((i) => likes[i]!))))}; tra tutti ${quantiles(over((likes) => Math.max(...likes)))}`);
console.log(`Legame tra voto e gusto tra i finalisti: ${quantiles(TASTES.map((weights) => correlation(finals.map(({ total }) => total), finals.map((level) => like(weights, level)))))}`);
