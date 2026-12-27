/** Le regole del kernel (specifica, §4.5, §4.7 e §4.8). Funzioni pure: stessi fatti, stessa decisione. */

export type AttemptRule = 'R1_invalid' | 'R2_cycle' | 'R3_hard_fail' | 'Q3_regression' | 'Q4_no_gain' | 'R4_accept' | 'R5_revise' | 'R6_reservations';
export type RunRule = 'K2_change_strategy' | 'K3_completed' | 'K4_unreachable' | 'K5_budget' | 'K7_stop';
export type Severity = 'low' | 'medium' | 'high';

export interface AttemptFacts {
  /** Falso se il delta non si applica, o se l'Architect non ha risposto. */
  applied: boolean;
  /** Vero se il livello ottenuto è la base o uno già visto in questo compito. */
  seen: boolean;
  blocked: boolean;
  judgement: 'Q1_improved' | 'Q3_regression' | 'Q4_no_gain';
  /** Il verificatore non sa dire qualcosa su un oggetto toccato. */
  unknowns: boolean;
  review: 'pending' | 'no_response' | { verdict: 'approve' | 'reject'; severities: Severity[] };
  critic: 'binding' | 'advisory';
}

/** `candidate`: se i tentativi finiscono, questa versione si può ancora accettare con riserva. */
export interface Closing { rule: AttemptRule; candidate: boolean }

/** Prima ciò che costa poco: il Critic vede solo versioni che il resto delle regole terrebbe. */
export function closeAttempt({ applied, seen, blocked, judgement, unknowns, review, critic }: AttemptFacts): Closing | 'review' {
  if (!applied) return { rule: 'R1_invalid', candidate: false };
  if (seen) return { rule: 'R2_cycle', candidate: false };
  if (blocked) return { rule: 'R3_hard_fail', candidate: false };
  if (judgement !== 'Q1_improved') return { rule: judgement, candidate: false };
  if (review === 'pending') return 'review';
  if (review === 'no_response') return { rule: 'R6_reservations', candidate: true };
  if (critic === 'advisory' || review.verdict === 'approve') return { rule: unknowns ? 'R6_reservations' : 'R4_accept', candidate: true };
  return { rule: 'R5_revise', candidate: !review.severities.includes('high') };
}

/** A tentativi finiti: il candidato con meno rilievi e, a parità, il più vecchio. */
export function bestCandidate<T extends { findings: number }>(candidates: T[]): T | null {
  return candidates.reduce<T | null>((best, candidate) => (best === null || candidate.findings < best.findings ? candidate : best), null);
}

export const PARKED_LIMIT = 5;
export const CHANGES_LIMIT = 3;
export const EMPTY_LIMIT = 3;

export interface RunFacts {
  stop: boolean;
  /** Quale voce del budget è finita. */
  over_budget: string | null;
  target_reached: boolean;
  director_done: boolean;
  parked_in_row: number;
  changes_without_acceptance: number;
  empty_requests: number;
}

/** Si valuta tra un tentativo e l'altro. `null` se si può continuare. */
export function decideRun(facts: RunFacts): RunRule | null {
  if (facts.stop) return 'K7_stop';
  if (facts.target_reached || facts.director_done) return 'K3_completed';
  if (facts.over_budget) return 'K5_budget';
  const stuck = facts.parked_in_row >= PARKED_LIMIT;
  if (facts.empty_requests >= EMPTY_LIMIT || (stuck && facts.changes_without_acceptance >= CHANGES_LIMIT)) return 'K4_unreachable';
  return stuck ? 'K2_change_strategy' : null;
}
