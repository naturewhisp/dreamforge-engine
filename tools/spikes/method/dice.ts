/**
 * Perché rimisurare con semi nuovi peggiora il ciclo (E1)? Due livelli quasi uguali si confrontano con gli stessi dadi
 * o con dadi diversi: quanto balla la differenza? Uso: `node tools/spikes/method/dice.ts <cartella del gioco> <file di E1>...`.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { evaluateLevel, type GameConcept } from '@dreamforge/engine-web';
import { compile, type Blueprint } from '../../../agent-runtime/src/blueprint.ts';

const [game, ...files] = process.argv.slice(2);
const concept: GameConcept = JSON.parse(readFileSync(join(game!, 'concept.json'), 'utf8'));
const mean = (values: number[]): number => values.reduce((sum, value) => sum + value, 0) / values.length;
const deviation = (values: number[]): number => Math.sqrt(mean(values.map((value) => (value - mean(values)) ** 2)) * values.length / (values.length - 1));
const total = (blueprint: Blueprint, seed: number, trials: number) => evaluateLevel(compile(blueprint, concept, 'level_draft'), concept, { seed, trials }).total;
const [same, different, single]: [number[], number[], number[]] = [[], [], []];
for (const file of files) {
  const { versions } = JSON.parse(readFileSync(file, 'utf8')) as { versions: { blueprint: Blueprint }[] };
  // Due versioni di fila a fine ciclo: differiscono per una modifica, come campione e candidato.
  const [before, after] = versions.slice(-2).map(({ blueprint }) => blueprint) as [Blueprint, Blueprint];
  const dice = Array.from({ length: 10 }, (_, index) => 500 + index);
  const [old, next] = [dice.map((seed) => total(before, seed, 16)), dice.map((seed) => total(after, seed, 16))];
  single.push(deviation(old));
  same.push(deviation(next.map((value, index) => value - old[index]!)));
  different.push(deviation(next.map((value, index) => value - old[(index + 1) % old.length]!)));
}
console.log(`Quanto balla il voto di un livello, 16 prove: ${mean(single).toFixed(4)}`);
console.log(`Quanto balla la differenza tra due versioni vicine: stessi dadi ${mean(same).toFixed(4)}, dadi diversi ${mean(different).toFixed(4)}. Guadagno minimo richiesto da Q1: 0.003`);
