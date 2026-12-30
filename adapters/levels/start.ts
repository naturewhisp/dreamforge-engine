/**
 * Una partenza di una gara per i giochi di livelli: progetta un livello e ne scrive il voto vero (ADR-033).
 * Uso: `node adapters/levels/start.ts <cartella del gioco> --seed N --options '{"regression_tolerance":0.1}'`.
 * Le manopole non indicate prendono il valore delle regole del progetto. Esce con 4 se il seme è riservato alle persone.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { evaluateLevel, type GameConcept } from '@dreamforge/engine-web';
import { compile } from '../../agent-runtime/src/blueprint.ts';
import { designLevel } from '../../agent-runtime/src/design_level.ts';
import { loadProjectRules } from '../../agent-runtime/src/project_rules.ts';
import { REGRESSION_TOLERANCE } from '../../agent-runtime/src/ratchet.ts';
import { seedProblem } from '../../agent-runtime/src/reserved.ts';
import { NO_RULES } from '../../method/rules.ts';

/** Voto vero: prove che il ciclo non ha mai visto. */
const TRUTH = { seed: 7777, trials: 200 };
const { values, positionals: [game = '.'] } = parseArgs({ allowPositionals: true, options: { seed: { type: 'string', default: '1' }, options: { type: 'string', default: '{}' }, iterations: { type: 'string', default: '200' } } });
const seed = Number(values.seed);
if (seedProblem(seed)) process.exit(4);
const concept: GameConcept = JSON.parse(readFileSync(join(game, 'concept.json'), 'utf8'));
const file = join(game, 'rules.json');
const rules = existsSync(file) ? loadProjectRules(file) : NO_RULES;
const { regression_tolerance = rules.knob('regression_tolerance', REGRESSION_TOLERANCE) } = JSON.parse(values.options) as { regression_tolerance?: number };
const iterations = Number(values.iterations);
const { champion } = designLevel(concept, { seed, iterations, patience: iterations, trials: 16, tolerance: regression_tolerance });
console.log(evaluateLevel(compile(champion, concept, 'level_start'), concept, TRUTH).total);
