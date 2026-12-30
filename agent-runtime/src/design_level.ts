import { evaluateLevel, type Aspect, type GameConcept, type Scorecard } from '@dreamforge/engine-web';
import { compile, type Blueprint } from './blueprint.ts';
import { MockDesigner } from './mock_designer.ts';
import { improve, type ImproveResult, type ImproveStep } from './ratchet.ts';

export interface DesignOptions {
  seed: number;
  iterations: number;
  patience: number;
  /** Ripetizioni per stimare la difficoltà di ogni passaggio. */
  trials: number;
  tolerance?: number;
  onStep?: (step: ImproveStep<Scorecard>) => void;
}

/** Parte dal livello più ingenuo e lo migliora finché ci riesce o finisce il budget. */
export function designLevel(concept: GameConcept, { seed, iterations, patience, trials, tolerance, onStep }: DesignOptions): ImproveResult<Blueprint, Scorecard> {
  const designer = new MockDesigner(concept, seed);
  return improve<Blueprint, Scorecard>({
    initial: MockDesigner.naive(seed),
    evaluate: (blueprint) => evaluateLevel(compile(blueprint, concept, 'level_draft'), concept, { trials }),
    propose: (blueprint, { focus, evaluation }) => designer.propose(blueprint, focus as Aspect, evaluation),
    maxIterations: iterations, patience,
    ...(tolerance === undefined ? {} : { tolerance }),
    ...(onStep ? { onStep } : {}),
  });
}
