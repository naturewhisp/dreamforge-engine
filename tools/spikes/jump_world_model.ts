/**
 * Prova per l'ADR-023: un modello del mondo in miniatura. Una piccola rete guarda salti già simulati e
 * impara a prevedere quanti riescono. Si misura quanto sbaglia su salti nuovi, dentro e fuori da ciò
 * che ha visto. Uso: `node tools/spikes/jump_world_model.ts [esempi]`. Dura circa due minuti.
 *
 * Con un secondo numero, le notti, prova l'ADR-025: a parità di esempi, un decimo dei salti normali lascia
 * il posto a «sogni strani». Stesso esame per tutti, e nessun sogno cade nella zona dell'esame.
 * `node tools/spikes/jump_world_model.ts 1500 4` dura circa otto minuti; un terzo numero dice da quale notte partire.
 */
import { playtest, type Entity, type Level } from '@dreamforge/engine-web';
import { readFileSync } from 'node:fs';

const base = JSON.parse(readFileSync(new URL('../../contracts/examples/level/valid/three_platforms.json', import.meta.url), 'utf8')) as Level;
let seed = 5;
const random = (low: number, high: number): number => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return low + ((high - low) * seed) / 2 ** 32; };

/** Vuoto, dislivello, profondità di partenza e di arrivo, spostamento di lato. */
type Jump = [gap: number, rise: number, start: number, landing: number, aside: number];
type Kind = 'seen' | 'unseen' | 'strange';
const RANGES: Record<Kind, [number, number][]> = {
  seen: [[1.5, 5], [-1.5, 1.4], [2.5, 6], [2, 6], [0, 2.5]],
  // Vuoti e discese che la rete non incontra mai durante l'addestramento.
  unseen: [[5, 6.5], [-4, -1.5], [2.5, 6], [2, 6], [0, 2.5]],
  // Esagerano tutto, anche ciò che l'esame non chiede.
  strange: [[0.5, 9], [-7, 2.5], [1.2, 9], [1.2, 9], [0, 5]],
};
const draw = (kind: Kind): Jump => RANGES[kind].map(([low, high]) => random(low, high)) as Jump;

function simulate([gap, rise, start, landing, aside]: Jump, trials: number): number {
  const level = structuredClone(base);
  const box = (id: string, position: [number, number, number], scale: [number, number, number], over: Partial<Entity> = {}): Entity => ({ id, semantic_class: 'platform', mesh: { primitive: 'cube' }, transform: { position, rotation: [0, 0, 0, 1], scale }, material_id: 'mat_stone', body: 'static', support: { type: 'none' }, ...over });
  const x = start / 2 + gap + landing / 2;
  level.scene.bounds = { min: [-60, -20, -60], max: [60, 40, 60] };
  level.scene.entities = [box('platform_00', [0, -0.5, 0], [start, 1, 4]), box('platform_01', [x, rise - 0.5, aside], [landing, 1, 4]), box('goal_01', [x, rise + 1, aside], [0.6, 2, 0.6], { semantic_class: 'goal', support: { type: 'surface', target_id: 'platform_01' } })];
  level.rules = { player_spawn: [0, 0, 0], goal_id: 'goal_01', hazard_ids: [], collectible_ids: [], movers: [] };
  return playtest(level, { trials, seed: 3 }).edges[0]?.success_rate ?? 0;
}

// Rete: 5 ingressi, due strati da 32, un'uscita tra 0 e 1. Discesa del gradiente con Adam.
const SIZES = [5, 32, 32, 1];
const fresh = (): Float64Array[] => SIZES.slice(1).map((out, layer) => Float64Array.from({ length: out * (SIZES[layer]! + 1) }, () => random(-1, 1) * Math.sqrt(2 / SIZES[layer]!)));
let weights = fresh();
const normal = (jump: Jump): number[] => jump.map((value, index) => { const [low, high] = RANGES.seen[index]!; return ((value - low) / (high - low)) * 2 - 1; });
function forward(input: number[]): number[][] {
  const values = [input];
  weights.forEach((table, layer) => {
    const from = values[layer]!;
    const width = from.length + 1;
    values.push(Array.from({ length: SIZES[layer + 1]! }, (_, node) => {
      let sum = table[node * width + from.length]!;
      for (let k = 0; k < from.length; k++) sum += table[node * width + k]! * from[k]!;
      return layer === weights.length - 1 ? 1 / (1 + Math.exp(-sum)) : Math.tanh(sum);
    }));
  });
  return values;
}
const predict = (jump: Jump): number => forward(normal(jump)).at(-1)![0]!;
function train(data: { jump: Jump; rate: number }[], epochs: number): void {
  const [m, v] = [weights.map((w) => new Float64Array(w.length)), weights.map((w) => new Float64Array(w.length))];
  let step = 0;
  for (let epoch = 0; epoch < epochs; epoch++) {
    const order = data.map((item) => ({ item, key: random(0, 1) })).sort((a, b) => a.key - b.key);
    for (let at = 0; at < order.length; at += 32) {
      const slopes = weights.map((w) => new Float64Array(w.length));
      for (const { item: { jump, rate } } of order.slice(at, at + 32)) {
        const values = forward(normal(jump));
        let error = [values.at(-1)![0]! - rate];
        for (let layer = weights.length - 1; layer >= 0; layer--) {
          const from = values[layer]!;
          const width = from.length + 1;
          const back = new Array<number>(from.length).fill(0);
          error.forEach((e, node) => {
            for (let k = 0; k < from.length; k++) { slopes[layer]![node * width + k]! += e * from[k]!; back[k]! += e * weights[layer]![node * width + k]!; }
            slopes[layer]![node * width + from.length]! += e;
          });
          error = back.map((e, k) => e * (1 - from[k]! ** 2));
        }
      }
      step++;
      const rate = 0.004 * (1 - epoch / epochs) + 0.0002;
      weights.forEach((table, layer) => table.forEach((_, k) => {
        const g = slopes[layer]![k]! / 32;
        m[layer]![k] = 0.9 * m[layer]![k]! + 0.1 * g;
        v[layer]![k] = 0.999 * v[layer]![k]! + 0.001 * g * g;
        table[k]! -= (rate * (m[layer]![k]! / (1 - 0.9 ** step))) / (Math.sqrt(v[layer]![k]! / (1 - 0.999 ** step)) + 1e-8);
      }));
    }
  }
}

const count = Number(process.argv[2] ?? 1500);
const nights = Number(process.argv[3] ?? 0);
const first = Number(process.argv[4] ?? 1);
if (nights > 0) {
  const exams = (['seen', 'unseen'] as const).map((kind) => Array.from({ length: 300 }, () => draw(kind)).map((jump) => ({ jump, rate: simulate(jump, 200) })));
  const dream = (): Jump => { for (;;) { const jump = draw('strange'); if (!(jump[0] >= 5 && jump[0] <= 6.5 && jump[1] >= -4 && jump[1] <= -1.5)) return jump; } };
  for (let night = first; night < first + nights; night++) {
    seed = 1000 * night;
    const learn = (jump: Jump) => ({ jump, rate: simulate(jump, 40) });
    const ordinary = Array.from({ length: count }, () => learn(draw('seen')));
    const strange = Array.from({ length: Math.round(count / 10) }, () => learn(dream()));
    for (const [name, data] of [['solo salti normali', ordinary], ['un decimo di sogni strani', [...strange, ...ordinary.slice(strange.length)]]] as const) {
      seed = 1000 * night + 1;
      weights = fresh();
      train([...data], 300);
      const [known, unknown] = exams.map((exam) => (100 * exam.reduce((sum, { jump, rate }) => sum + Math.abs(predict(jump) - rate), 0)) / exam.length);
      const fooled = exams[1]!.filter(({ jump, rate }) => predict(jump) > 0.5 && rate === 0).length;
      console.log(`Notte ${night}, ${name}: errore ${known!.toFixed(1)} punti sui salti dello stesso tipo, ${unknown!.toFixed(1)} su quelli mai visti; impossibili dati per buoni ${fooled} su 300`);
    }
  }
  process.exit();
}
let clock = performance.now();
const data = Array.from({ length: count }, () => draw('seen')).map((jump) => ({ jump, rate: simulate(jump, 40) }));
const simulated = (performance.now() - clock) / 1000;
clock = performance.now();
train(data, 300);
console.log(`${count} salti simulati in ${simulated.toFixed(0)} s, rete addestrata in ${((performance.now() - clock) / 1000).toFixed(0)} s`);
const mean = data.reduce((sum, { rate }) => sum + rate, 0) / count;
for (const kind of ['seen', 'unseen'] as const) {
  const exam = Array.from({ length: 300 }, () => draw(kind)).map((jump) => ({ jump, rate: simulate(jump, 200) }));
  const gap = (guess: (jump: Jump) => number) => exam.map(({ jump, rate }) => Math.abs(guess(jump) - rate));
  const errors = gap(predict).sort((a, b) => a - b);
  const average = (list: number[]) => (100 * list.reduce((sum, value) => sum + value, 0)) / list.length;
  const fooled = exam.filter(({ jump, rate }) => predict(jump) > 0.5 && rate === 0).length;
  console.log(`${kind === 'seen' ? 'Salti nuovi, dello stesso tipo' : 'Salti di un tipo mai visto    '}: errore medio ${average(errors).toFixed(1)} punti (tirando sempre la media ${average(gap(() => mean)).toFixed(1)}), 9 su 10 entro ${(100 * errors[269]!).toFixed(0)}; dati per buoni ma impossibili ${fooled} su 300`);
}
const sample = draw('seen');
const timed = (run: () => unknown, times: number) => { const from = performance.now(); for (let k = 0; k < times; k++) run(); return (performance.now() - from) / times; };
console.log(`Tempo per salto: simulazione ${timed(() => simulate(sample, 40), 20).toFixed(0)} ms, rete ${(timed(() => predict(sample), 20000) * 1000).toFixed(0)} microsecondi`);
