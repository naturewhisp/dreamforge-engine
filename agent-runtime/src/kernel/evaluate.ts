/** La misura di un livello, ridotta a ciò che serve per decidere e per capire dopo. */
import { evaluateLevel, type Aspect, type CheckName, type EdgeReport, type GameConcept, type Level, type VerificationReport } from '@dreamforge/engine-web';

/** Difetto che c'era già prima: non blocca, diventa un compito. */
export interface Defect { check: CheckName; quantity: string; entity_id: string; detail: string }

/** Un passaggio del percorso: quanto riesce, e da dove lo si affronta. */
export type Passage = Pick<EdgeReport, 'to' | 'success_rate' | 'start' | 'heading'>;

export interface Summary {
  blocked_by: string[];
  aspects: Record<Aspect, number>;
  total: number;
  verification: VerificationReport['result'] | null;
  inherited: Defect[];
  playtest: { edges: Passage[]; duration_s: number } | null;
}

export interface EvaluationRequest { level: Level; base: Level; concept: GameConcept; max_entities: number; defect: Defect | null }
export type Evaluate = (request: EvaluationRequest) => Summary;

/** Misura con il verificatore e il giocatore simulato dell'engine. */
export const engineEvaluate = ({ trials = 16, seed = 1 }: { trials?: number; seed?: number } = {}): Evaluate => ({ level, base, concept, max_entities, defect }) => {
  const { blocked_by, aspects, total, verification, playtest } = evaluateLevel(level, concept, {
    trials, seed, base: base.scene, maxEntities: max_entities, ...(defect ? { targets: [{ check: defect.check, entity_id: defect.entity_id }] } : {}),
  });
  return {
    blocked_by, aspects, total, verification: verification?.result ?? null,
    inherited: (verification?.checks ?? []).filter(({ status, origin }) => status === 'fail' && origin === 'inherited').map(({ check, quantity, entity_ids, measured, unit, detail }) => ({
      check, quantity, entity_id: entity_ids[0] ?? 'scene', detail: detail ?? `${check}.${quantity}: ${measured ?? 'non misurabile'}${unit ? ` ${unit}` : ''}`,
    })),
    playtest: playtest && { edges: playtest.edges.map(({ to, success_rate, start, heading }) => ({ to, success_rate, start, heading })), duration_s: playtest.duration_s },
  };
};
