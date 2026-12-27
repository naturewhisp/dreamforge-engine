/**
 * Progetta un livello da un concept, migliorandolo un passo alla volta.
 * Uso: `npm run design -- --concept <file> --out <cartella> [--seed 1] [--iterations 300]`.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { validateContract, type GameConcept } from '@dreamforge/engine-web';
import { compile } from './blueprint.ts';
import { designLevel } from './design_level.ts';
import { seedProblem } from './reserved.ts';

const { values } = parseArgs({
  options: {
    concept: { type: 'string' }, out: { type: 'string' }, seed: { type: 'string', default: '1' }, iterations: { type: 'string', default: '300' },
    patience: { type: 'string', default: '120' }, trials: { type: 'string', default: '16' },
  },
});
if (!values.concept || !values.out) {
  console.error('indica --concept e --out');
  process.exit(2);
}
const reserved = seedProblem(Number(values.seed));
if (reserved) {
  console.error(reserved);
  process.exit(2);
}
const concept: GameConcept = JSON.parse(readFileSync(values.concept, 'utf8'));
const errors = validateContract('game_concept', concept);
if (errors.length > 0) {
  console.error(`concept non valido: ${errors.map(({ path, message }) => `${path} ${message}`).join('; ')}`);
  process.exit(2);
}

const started = Date.now();
const result = designLevel(concept, {
  seed: Number(values.seed), iterations: Number(values.iterations), patience: Number(values.patience), trials: Number(values.trials),
  onStep: ({ iteration, accepted, champion, focus }) => {
    if (accepted) console.log(`${String(iteration).padStart(4)}  ${champion.total.toFixed(3)}  ${focus}  ${JSON.stringify(champion.aspects)}`);
  },
});

mkdirSync(values.out, { recursive: true });
const save = (name: string, content: unknown) => writeFileSync(join(values.out!, name), `${JSON.stringify(content, null, 1)}\n`);
const versions = result.versions.map(({ iteration, value, evaluation }) => ({
  iteration, total: evaluation.total, aspects: evaluation.aspects, duration_s: evaluation.playtest?.duration_s ?? 0,
  success_rates: evaluation.playtest?.edges.map(({ success_rate }) => success_rate) ?? [], blueprint: value,
}));
const count = (rule: string) => result.history.filter((step) => step.rule === rule).length;
save('history.json', {
  concept_id: concept.concept_id, seed: Number(values.seed), designer: 'mock', attempts: result.history.length, stopped: result.stopped,
  accepted: count('Q1_improved'), rejected: { blocked: count('Q2_blocked'), regression: count('Q3_regression'), no_gain: count('Q4_no_gain') }, versions,
});
save('level.json', compile(result.champion, concept, 'level_final'));
save('tape.json', result.evaluation.playtest!.tape);
console.log(`${result.versions[0]!.evaluation.total} -> ${result.evaluation.total} in ${result.history.length} tentativi e ${Math.round((Date.now() - started) / 1000)} s`);
