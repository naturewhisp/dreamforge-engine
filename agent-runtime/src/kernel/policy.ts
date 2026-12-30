/**
 * Dallo stato agli eventi: che cosa si decide, e come si registra. Nessuna funzione legge orologi,
 * disco o modelli, quindi la ripetizione del registro può rifare ogni scelta e confrontarla.
 */
import { applyLevelDelta, type Decision, type ExpandedOperations, type Level } from '@dreamforge/engine-web';
import { judge, MIN_GAIN, REGRESSION_TOLERANCE } from '../ratchet.ts';
import type { DirectorChoice } from '../roles/types.ts';
import type { Defect, Evaluate, Summary } from './evaluate.ts';
import { bestCandidate, closeAttempt, type AttemptFacts, type RunFacts, type RunRule } from './rules.ts';
import { defectKey, severitiesOf, type Attempt, type Checked, type KernelEvent, type Profile, type RunState } from './state.ts';

const MAX_TEXT = 280;
const short = (text: string): string => (text.length > MAX_TEXT ? `${text.slice(0, MAX_TEXT - 1)}…` : text);
const serial = (prefix: string, number: number): string => `${prefix}_${String(number).padStart(4, '0')}`;
const percent = (value: number): string => String(Math.round(value * 1000) / 10).replace('.', ',');

export const attemptId = (state: RunState): string => serial('att', state.counts.attempts + 1);

/** Un gruppo di eventi che entra nel registro insieme, con identificativi progressivi. */
export class Batch {
  readonly events: KernelEvent[] = [];
  private readonly state: RunState;
  private readonly runId: string;
  private decisions = 0;
  private tasks = 0;

  constructor(state: RunState, runId: string) {
    this.state = state;
    this.runId = runId;
  }

  add(...events: KernelEvent[]): this {
    this.events.push(...events);
    return this;
  }

  decide(over: Pick<Decision, 'subject' | 'outcome' | 'rationale'> & Partial<Decision>): this {
    this.decisions++;
    return this.add({ type: 'decision', decision: {
      schema_version: '0.1', decision_id: serial('dec', this.state.counts.decisions + this.decisions), run_id: this.runId, task_id: this.state.task?.task_id ?? null,
      class: 'operational', decided_by: 'kernel', rule_id: null, evidence: [], alternatives: [], ...over, rationale: short(over.rationale),
    } });
  }

  queue(task: { goal: string; focus: RunState['queue'][number]['focus']; boldness: number; defect: Defect | null }): this {
    this.tasks++;
    return this.add({ type: 'task_queued', task: { task_id: serial('task', this.state.counts.tasks + this.tasks), ...task } });
  }

  /** `K1`: ogni difetto ereditato non ancora noto diventa un compito. */
  inheritedDefects({ inherited }: Summary): this {
    const known = new Set(this.state.known_defects);
    for (const defect of inherited) {
      if (known.has(defectKey(defect))) continue;
      known.add(defectKey(defect));
      this.decide({ subject: defect.entity_id, outcome: 'task_created', rule_id: 'K1_inherited_defect', rationale: defect.detail, task_id: null });
      this.queue({ goal: `Correggere ${defect.check} di ${defect.entity_id}`, focus: 'readability', boldness: 1, defect });
    }
    return this;
  }
}

/** Applica e misura un tentativo. La misura è la parte lenta: si salta se il livello è già stato visto. */
export function checkAttempt(state: RunState, base: Level, { delta, problem }: Attempt, evaluate: Evaluate): Checked {
  const { task, concept, mandate } = state;
  if (!delta) return { ok: false, error: problem ?? 'nessuna proposta' };
  if (delta.author.role !== 'architect') return { ok: false, error: `il ruolo ${delta.author.role} non può modificare il livello` };
  const extended = delta.extends_attempt_id;
  const previous = extended === null ? undefined : task!.operations[extended];
  if (extended !== null && !previous) return { ok: false, error: `il tentativo ${extended} non esiste in questo compito` };
  const result = applyLevelDelta(base, delta, previous ? { previous } : {});
  if (!result.ok) {
    const details = result.error.details?.map(({ path, message }) => `${path} ${message}`).join('; ');
    return { ok: false, error: `${result.error.code}: ${details || result.error.message}` };
  }
  const seen = task!.seen.includes(result.state_hash);
  const evaluation = seen ? state.evaluation : evaluate({ level: result.level, base, concept, max_entities: mandate.limits.max_entities_per_scene, defect: task!.defect, current: state.evaluation });
  return { ok: true, state_hash: result.state_hash, seen, expanded: result.expanded, evaluation };
}

function factsOf({ evaluation, best, task, attempt, settings }: RunState): AttemptFacts {
  const { checked, critique } = attempt!;
  const facts: AttemptFacts = { applied: false, seen: false, blocked: false, judgement: 'Q4_no_gain', unknowns: false, review: 'pending', critic: settings.critic };
  if (!checked?.ok) return facts;
  const { rule } = judge(evaluation, checked.evaluation, best, { gain: task!.defect ? 0 : MIN_GAIN, tolerance: settings.tolerance ?? REGRESSION_TOLERANCE });
  return {
    ...facts, applied: true, seen: checked.seen, blocked: checked.evaluation.blocked_by.length > 0,
    judgement: rule === 'Q2_blocked' ? 'Q4_no_gain' : rule, unknowns: checked.evaluation.verification === 'pass_with_unknowns',
    review: critique === undefined ? 'pending' : critique === null ? 'no_response' : { verdict: critique.verdict, severities: severitiesOf(critique) },
  };
}

/** Chiude il tentativo in corso e, se serve, il compito. Restituisce `review` se manca il parere del Critic. */
export function concludeAttempt(state: RunState, runId: string): KernelEvent[] | 'review' {
  const attempt = state.attempt!;
  const task = state.task!;
  const { attempt_id, checked, critique } = attempt;
  const closing = closeAttempt(factsOf(state));
  if (closing === 'review') return 'review';
  const { rule, candidate } = closing;
  const batch = new Batch(state, runId);
  const evidence = [attempt_id, ...(critique ? [critique.critique_id] : [])];

  if (checked?.ok && (rule === 'R4_accept' || rule === 'R6_reservations')) {
    const reason = attempt.snapshot === null ? 'mancano le immagini per il Critic' : critique === null ? 'il Critic non ha risposto' : rule === 'R6_reservations' ? 'il verificatore ha un dubbio su un oggetto' : 'verificatore e Critic d’accordo';
    batch.add({ type: 'attempt_closed', attempt_id, outcome: rule === 'R4_accept' ? 'accepted' : 'accepted_with_reservations', rule, finding: '' });
    return accept(batch, state, { attempt_id, state_hash: checked.state_hash, evaluation: checked.evaluation }, rule, reason, evidence).events;
  }

  const finding = describe(state, rule);
  const last = task.attempts + 1 >= state.mandate.budget.max_attempts_per_task;
  // Con l'ultimo tentativo `R5` non si applica: decidono `R6` o `R7`.
  if (!(last && rule === 'R5_revise')) batch.decide({ subject: attempt_id, outcome: 'rejected', rule_id: rule, evidence, rationale: finding });
  batch.add({ type: 'attempt_closed', attempt_id, outcome: candidate ? 'candidate' : 'rejected', rule, finding });
  if (!last) return batch.events;

  const own = candidate && checked?.ok ? [{ attempt_id, findings: critique?.findings.length ?? 0, state_hash: checked.state_hash, evaluation: checked.evaluation }] : [];
  const chosen = bestCandidate([...task.candidates, ...own]);
  if (chosen) return accept(batch, state, chosen, 'R6_reservations', `tentativi finiti, ${chosen.findings} rilievi non gravi`, [chosen.attempt_id]).events;
  batch.decide({ subject: task.task_id, outcome: 'parked', rule_id: 'R7_park', evidence: [attempt_id], rationale: `Nessuna versione accettabile in ${task.attempts + 1} tentativi. Ultimo: ${finding}` });
  return batch.add({ type: 'task_closed', task_id: task.task_id, status: 'parked', attempt_id: null }).events;
}

interface Accepted { attempt_id: string; state_hash: string; evaluation: Summary }

function accept(batch: Batch, state: RunState, { attempt_id, state_hash, evaluation }: Accepted, rule: 'R4_accept' | 'R6_reservations', reason: string, evidence: string[]): Batch {
  const task = state.task!;
  const status = rule === 'R4_accept' ? 'accepted' : 'accepted_with_reservations';
  const gain = `Voto da ${percent(state.evaluation.total)} a ${percent(evaluation.total)}`;
  return batch
    .decide({ subject: attempt_id, outcome: status, rule_id: rule, evidence, rationale: `${gain}: ${reason}` })
    .decide({ subject: 'level', outcome: 'new_version', rule_id: 'Q1_improved', evidence: [attempt_id], rationale: task.defect ? `${gain}, difetto corretto: ${task.defect.detail}` : gain })
    .add({ type: 'task_closed', task_id: task.task_id, status, attempt_id }, { type: 'level_updated', level_hash: state_hash, evaluation, attempt_id })
    .inheritedDefects(evaluation);
}

/** Che cosa è andato storto, in parole che l'Architect può usare al tentativo dopo. */
function describe(state: RunState, rule: string): string {
  const { checked, critique } = state.attempt!;
  if (!checked?.ok) return checked?.error ?? 'nessuna misura';
  const { evaluation } = checked;
  if (rule === 'R2_cycle') return 'Il livello è identico a uno già provato: serve un approccio diverso';
  if (rule === 'R3_hard_fail') return evaluation.blocked_by.join('; ');
  if (rule === 'Q3_regression') {
    return Object.entries(state.best).filter(([aspect, value]) => (evaluation.aspects[aspect as keyof typeof evaluation.aspects] ?? 0) < value)
      .map(([aspect, value]) => `${aspect} da ${percent(value)} a ${percent(evaluation.aspects[aspect as keyof typeof evaluation.aspects])}`).join(', ');
  }
  if (rule === 'Q4_no_gain') return `Voto ${percent(evaluation.total)}, serve più di ${percent(state.evaluation.total)}`;
  return critique?.findings.map(({ observation }) => observation).join('; ') || 'Respinto dal Critic';
}

/** Dove si trova il livello accettato da un gruppo di eventi: serve a salvarlo. */
export function acceptedOperations(state: RunState, attemptId: string): ExpandedOperations {
  const { attempt, task } = state;
  if (attempt?.attempt_id === attemptId && attempt.checked?.ok) return attempt.checked.expanded;
  return task!.operations[attemptId]!;
}

/** I fatti che decidono se continuare. Tempo, disco e arresto li fornisce chi chiama. */
export function runFacts(state: RunState, { stop, over_budget }: Pick<RunFacts, 'stop' | 'over_budget'>): RunFacts {
  const { evaluation, mandate, task, queue, parked_in_row, changes_without_acceptance, empty_requests, director_done } = state;
  const target = mandate.targets?.level_score;
  return {
    stop, over_budget, director_done, empty_requests, changes_without_acceptance,
    // I difetti in coda vengono prima dell'obiettivo: un livello consegnato non deve averne.
    target_reached: target !== undefined && evaluation.total >= target && !task && queue.length === 0,
    parked_in_row: task ? 0 : parked_in_row,
  };
}

const REASONS = { K3_completed: 'completed', K4_unreachable: 'unreachable', K5_budget: 'budget', K7_stop: 'stopped' } as const;

/** Fine dell'esecuzione. Un compito aperto si chiude come interrotto. */
export function endRun(state: RunState, runId: string, rule: Exclude<RunRule, 'K2_change_strategy'>, detail: string): KernelEvent[] {
  const batch = new Batch(state, runId).decide({ subject: runId, outcome: REASONS[rule], rule_id: rule, rationale: detail });
  if (state.task) batch.add({ type: 'task_closed', task_id: state.task.task_id, status: 'aborted', attempt_id: null });
  return batch.add({ type: 'run_ended', reason: REASONS[rule] }).events;
}

/** Il kernel impone un cambio, il Director sceglie quale. Se non risponde si prosegue come prima. */
export function changeStrategy(state: RunState, runId: string, choice: DirectorChoice | null): KernelEvent[] {
  const batch = new Batch(state, runId).decide({
    subject: runId, outcome: 'strategy_change', rule_id: 'K2_change_strategy', evidence: state.parked.slice(-state.parked_in_row), rationale: `${state.parked_in_row} compiti parcheggiati di fila`,
  });
  if (choice) batch.decide({ subject: choice.strategy, outcome: 'strategy_chosen', class: 'strategic', decided_by: 'director', alternatives: choice.discarded, rationale: choice.rationale });
  return batch.add({ type: 'strategy_changed', strategy: choice?.strategy ?? state.strategy }).events;
}

const LIGHTER: Record<Profile, Profile> = { main: 'reduced', reduced: 'light', light: 'light' };

export function saveMemory(state: RunState, runId: string): KernelEvent[] {
  const profile = LIGHTER[state.profile];
  return new Batch(state, runId).decide({ subject: runId, outcome: `profile_${profile}`, rule_id: 'K6_memory', rationale: `La memoria GPU condivisa cresce: da ${state.profile} a ${profile}` })
    .add({ type: 'profile_changed', profile }).events;
}
