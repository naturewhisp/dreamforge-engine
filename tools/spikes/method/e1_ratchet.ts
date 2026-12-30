/**
 * Prova E1: il ciclo che migliora i livelli si illude dei propri voti? Motore vero, progettista simulato.
 * Ogni livello finale si rimisura con molte prove mai usate dal ciclo: quello è il voto vero.
 * Uso: `node tools/spikes/method/e1_ratchet.ts <regola> <seme>...`; una riga JSON per partenza.
 */
import { readFileSync } from 'node:fs';
import { evaluateLevel, type Aspect, type GameConcept, type Scorecard } from '@dreamforge/engine-web';
import { compile, type Blueprint } from '../../../agent-runtime/src/blueprint.ts';
import { MockDesigner } from '../../../agent-runtime/src/mock_designer.ts';
import { MIN_GAIN, REGRESSION_TOLERANCE } from '../../../agent-runtime/src/ratchet.ts';
import { seedProblem } from '../../../agent-runtime/src/reserved.ts';

interface Rule { trials: number; tolerance: number; fresh?: boolean; confirm?: number }
export const RULES: Record<string, Rule> = {
  oggi: { trials: 16, tolerance: REGRESSION_TOLERANCE },
  conferma: { trials: 16, tolerance: REGRESSION_TOLERANCE, confirm: 48 },
  semi_nuovi: { trials: 16, tolerance: REGRESSION_TOLERANCE, fresh: true },
  prove_64: { trials: 64, tolerance: REGRESSION_TOLERANCE },
  larga: { trials: 16, tolerance: 0.1 },
  conferma_larga: { trials: 16, tolerance: 0.1, confirm: 48 },
};
const ITERATIONS = 200;
const TRUTH = { seed: 7777, trials: 200 };

const concept: GameConcept = JSON.parse(readFileSync(new URL('../../../examples/tetti-al-tramonto/concept.json', import.meta.url), 'utf8'));
const [name = 'oggi', ...seeds] = process.argv.slice(2);
const rule = RULES[name]!;

const measure = (blueprint: Blueprint, options: { seed: number; trials: number }) => evaluateLevel(compile(blueprint, concept, 'level_draft'), concept, options);
const regressed = (card: Scorecard, best: Record<string, number>, skip?: string) =>
  Object.entries(best).some(([aspect, value]) => aspect !== skip && card.aspects[aspect as Aspect] < value - rule.tolerance);

for (const seed of seeds.map(Number)) {
  if (seedProblem(seed)) throw new Error(seedProblem(seed)!);
  const started = Date.now();
  let trials = 0;
  const evaluate = (blueprint: Blueprint, options: { seed: number; trials: number }) => {
    const card = measure(blueprint, options);
    trials += options.trials * (card.playtest?.edges.length ?? 0);
    return card;
  };
  const designer = new MockDesigner(concept, seed);
  let champion = MockDesigner.naive(seed);
  let card = evaluate(champion, { seed: 1, trials: rule.trials });
  const best: Record<string, number> = { ...card.aspects };
  const versions: { iteration: number; total: number; blueprint: Blueprint }[] = [{ iteration: 0, total: card.total, blueprint: champion }];
  const rejected = { blocked: 0, regression: 0, no_gain: 0, unconfirmed: 0 };
  let streak = 0;
  for (let iteration = 1; iteration <= ITERATIONS; iteration++) {
    const ranking = Object.entries(card.aspects).sort(([, a], [, b]) => a - b).filter(([, value], index) => index === 0 || value < 1);
    const proposal = designer.propose(champion, ranking[streak % ranking.length]![0] as Aspect, card);
    // Solo la difficoltà dipende dalle prove: se un altro aspetto è già sceso troppo, l'esito non può cambiare.
    const quick = measure(proposal, { seed: 1, trials: 1 });
    streak++;
    if (quick.blocked_by.length > 0) { rejected.blocked++; continue; }
    if (regressed(quick, best, 'difficulty')) { rejected.regression++; continue; }
    let candidate = evaluate(proposal, { seed: rule.fresh ? 1000 + iteration : 1, trials: rule.trials });
    if (regressed(candidate, best)) { rejected.regression++; continue; }
    if (candidate.total < card.total + MIN_GAIN) { rejected.no_gain++; continue; }
    if (rule.confirm) {
      candidate = evaluate(proposal, { seed: 2000 + iteration, trials: rule.confirm });
      if (regressed(candidate, best) || candidate.total < card.total + MIN_GAIN) { rejected.unconfirmed++; continue; }
    }
    [champion, card, streak] = [proposal, candidate, 0];
    for (const [aspect, value] of Object.entries(card.aspects)) best[aspect] = Math.max(best[aspect]!, value);
    versions.push({ iteration, total: card.total, blueprint: champion });
  }
  const seconds = Math.round((Date.now() - started) / 1000);
  const truth = measure(champion, TRUTH);
  console.log(JSON.stringify({ rule: name, seed, believed: card.total, true_total: truth.total, true_aspects: truth.aspects, believed_aspects: card.aspects, trials, seconds, rejected, versions }));
}
