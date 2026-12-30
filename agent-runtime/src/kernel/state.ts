/** Gli eventi del kernel e lo stato che se ne ricava. Rileggere gli eventi ridà sempre lo stesso stato. */
import type { Aspect, CritiqueReport, Decision, ExpandedOperations, GameConcept, LevelDelta, Mandate, Snapshot, StateHash } from '@dreamforge/engine-web';
import type { Defect, Summary } from './evaluate.ts';
import type { Severity } from './rules.ts';

export type EndReason = 'completed' | 'budget' | 'unreachable' | 'stopped' | 'error';
export type Profile = 'main' | 'reduced' | 'light';
export interface Settings {
  critic: 'binding' | 'advisory';
  /** Quanto terreno si può perdere in un aspetto. Manca nei registri scritti prima dell'ADR-035. */
  tolerance?: number;
}
/** Con che cosa si misura: regole di gioco, verificatore, numero di prove, modello. Cambiarlo a metà mescola voti diversi. */
export type Setup = Record<string, string | number>;
export interface Task { task_id: string; goal: string; focus: Aspect; boldness: number; defect: Defect | null }

export type Checked =
  | { ok: false; error: string }
  | { ok: true; state_hash: StateHash; seen: boolean; expanded: ExpandedOperations; evaluation: Summary };

export type KernelEvent =
  | { type: 'run_started'; mandate: Mandate; concept: GameConcept; settings: Settings; level_hash: StateHash; evaluation: Summary; setup?: Setup }
  | { type: 'run_paused' }
  /** `evaluation` c'è solo se si riprende con misure diverse: il livello corrente è stato rimisurato. */
  | { type: 'run_resumed'; setup?: Setup; evaluation?: Summary; settings?: Settings }
  | { type: 'run_ended'; reason: EndReason }
  | { type: 'decision'; decision: Decision }
  | { type: 'strategy_changed'; strategy: string }
  | { type: 'director_answered'; answer: 'none' | 'done' }
  | { type: 'profile_changed'; profile: Profile }
  | { type: 'task_queued'; task: Task }
  | { type: 'task_opened'; task_id: string }
  | { type: 'task_closed'; task_id: string; status: 'accepted' | 'accepted_with_reservations' | 'parked' | 'aborted'; attempt_id: string | null }
  | { type: 'attempt_proposed'; attempt_id: string; task_id: string; delta: LevelDelta | null; problem: string | null }
  | { type: 'attempt_checked'; attempt_id: string; checked: Checked }
  | { type: 'snapshot_taken'; attempt_id: string; snapshot: Snapshot | null; problem: string | null }
  | { type: 'attempt_reviewed'; attempt_id: string; critique: CritiqueReport | null }
  | { type: 'attempt_closed'; attempt_id: string; outcome: 'accepted' | 'accepted_with_reservations' | 'candidate' | 'rejected'; rule: string; finding: string }
  | { type: 'level_updated'; level_hash: StateHash; evaluation: Summary; attempt_id: string };

export interface Attempt {
  attempt_id: string;
  delta: LevelDelta | null;
  problem: string | null;
  checked: Checked | null;
  /** `undefined` finché non si è fotografato, `null` se il renderer non ha consegnato le immagini. */
  snapshot: Snapshot | null | undefined;
  /** `undefined` finché il Critic non è stato interpellato, `null` se non ha risposto. */
  critique: CritiqueReport | null | undefined;
}

export interface OpenTask extends Task {
  /** Tentativi chiusi. */
  attempts: number;
  seen: StateHash[];
  findings: string[];
  candidates: { attempt_id: string; findings: number; expanded: ExpandedOperations; evaluation: Summary; state_hash: StateHash }[];
  /** Operazioni di ogni tentativo applicabile, per i delta correttivi. */
  operations: Record<string, ExpandedOperations>;
}

export interface RunState {
  mandate: Mandate;
  concept: GameConcept;
  settings: Settings;
  level_hash: StateHash;
  evaluation: Summary;
  /** Massimo storico di ogni aspetto. */
  best: Record<string, number>;
  versions: { attempt_id: string | null; level_hash: StateHash; total: number }[];
  strategy: string;
  profile: Profile;
  queue: Task[];
  task: OpenTask | null;
  attempt: Attempt | null;
  known_defects: string[];
  parked: string[];
  parked_in_row: number;
  changes_without_acceptance: number;
  empty_requests: number;
  director_done: boolean;
  counts: { tasks: number; attempts: number; decisions: number };
  ended: EndReason | null;
  /** `null` nei registri scritti prima dell'ADR-034. */
  setup: Setup | null;
}

export const defectKey = ({ check, quantity, entity_id }: Defect): string => `${check}.${quantity}.${entity_id}`;
export const severitiesOf = (critique: CritiqueReport): Severity[] => critique.findings.map(({ severity }) => severity);

/** Modifica lo stato ricevuto. Il primo evento di ogni esecuzione è `run_started`. */
export function reduce(state: RunState | null, event: KernelEvent): RunState {
  if (event.type === 'run_started') {
    const { mandate, concept, settings, level_hash, evaluation, setup = null } = event;
    return {
      mandate, concept, settings, level_hash, evaluation, best: { ...evaluation.aspects }, versions: [{ attempt_id: null, level_hash, total: evaluation.total }],
      strategy: 'weakest', profile: 'main', queue: [], task: null, attempt: null, known_defects: [], parked: [], parked_in_row: 0, changes_without_acceptance: 0,
      empty_requests: 0, director_done: false, counts: { tasks: 0, attempts: 0, decisions: 0 }, ended: null, setup,
    };
  }
  if (!state) throw new Error(`il registro comincia con ${event.type}`);
  const { task, attempt } = state;
  switch (event.type) {
    case 'run_paused': break;
    case 'run_resumed':
      if (event.setup) state.setup = event.setup;
      if (event.settings) state.settings = event.settings;
      if (event.evaluation) {
        // I voti di prima non si confrontano con quelli nuovi: si riparte dal livello corrente, rimisurato.
        state.evaluation = event.evaluation;
        state.best = { ...event.evaluation.aspects };
        state.task = state.attempt = null;
      }
      break;
    case 'run_ended': state.ended = event.reason; break;
    case 'decision': state.counts.decisions++; break;
    case 'strategy_changed':
      state.strategy = event.strategy;
      state.parked_in_row = 0;
      state.changes_without_acceptance++;
      break;
    case 'director_answered':
      if (event.answer === 'done') state.director_done = true;
      else state.empty_requests++;
      break;
    case 'profile_changed': state.profile = event.profile; break;
    case 'task_queued':
      state.queue.push(event.task);
      state.counts.tasks++;
      state.empty_requests = 0;
      if (event.task.defect) state.known_defects.push(defectKey(event.task.defect));
      break;
    case 'task_opened':
      state.task = { ...state.queue.shift()!, attempts: 0, seen: [state.level_hash], findings: [], candidates: [], operations: {} };
      break;
    case 'attempt_proposed':
      state.attempt = { attempt_id: event.attempt_id, delta: event.delta, problem: event.problem, checked: null, snapshot: undefined, critique: undefined };
      state.counts.attempts++;
      break;
    case 'attempt_checked':
      attempt!.checked = event.checked;
      if (event.checked.ok) {
        task!.seen.push(event.checked.state_hash);
        task!.operations[event.attempt_id] = event.checked.expanded;
      }
      break;
    case 'snapshot_taken':
      attempt!.snapshot = event.snapshot;
      // Senza immagini il Critic non può giudicare: vale come una mancata risposta.
      if (!event.snapshot) attempt!.critique = null;
      break;
    case 'attempt_reviewed': attempt!.critique = event.critique; break;
    case 'attempt_closed': {
      const { checked, critique } = attempt!;
      if (event.outcome === 'candidate' && checked?.ok) {
        task!.candidates.push({ attempt_id: event.attempt_id, findings: critique?.findings.length ?? 0, expanded: checked.expanded, evaluation: checked.evaluation, state_hash: checked.state_hash });
      }
      if (event.finding) task!.findings.push(event.finding);
      task!.attempts++;
      state.attempt = null;
      break;
    }
    case 'task_closed':
      if (event.status === 'parked') {
        state.parked.push(event.task_id);
        state.parked_in_row++;
      } else if (event.status !== 'aborted') state.parked_in_row = state.changes_without_acceptance = 0;
      state.task = null;
      break;
    case 'level_updated':
      state.level_hash = event.level_hash;
      state.evaluation = event.evaluation;
      for (const [aspect, value] of Object.entries(event.evaluation.aspects)) state.best[aspect] = Math.max(state.best[aspect] ?? 0, value);
      state.versions.push({ attempt_id: event.attempt_id, level_hash: event.level_hash, total: event.evaluation.total });
      break;
  }
  return state;
}
