/** Ciò che il kernel chiede ai ruoli. Un ruolo riceve una vista e restituisce una proposta: non tocca altro. */
import type { Aspect, CritiqueReport, GameConcept, Level, LevelDelta } from '@dreamforge/engine-web';
import type { Defect, Summary } from '../kernel/evaluate.ts';

export interface ArchitectRequest {
  level: Level;
  concept: GameConcept;
  /** Aspetto da migliorare. */
  focus: Aspect;
  /** Difetto da correggere, se il compito è nato per questo. */
  defect: Defect | null;
  /** Quanto osare: 1 è una modifica piccola. */
  boldness: number;
  playtest: { edges: { to: string; success_rate: number }[]; duration_s: number } | null;
  /** Perché i tentativi precedenti di questo compito sono stati respinti. */
  findings: string[];
  seed: number;
  /** Numero del tentativo nell'intera esecuzione. */
  serial: number;
}
export type Architect = (request: ArchitectRequest, signal: AbortSignal) => LevelDelta | Promise<LevelDelta>;

/** Il Critic non riceve l'intento dichiarato dall'Architect: giudica ciò che vede. */
export interface CriticRequest { attempt_id: string; level: Level; concept: GameConcept; goal: string }
export type Critic = (request: CriticRequest, signal: AbortSignal) => CritiqueReport | Promise<CritiqueReport>;

export interface DirectorView {
  concept: GameConcept;
  current: Summary;
  strategy: string;
  tasks_opened: number;
  parked_in_row: number;
}
export interface DirectorTask { goal: string; focus: Aspect; boldness: number }
export interface DirectorChoice { strategy: string; discarded: string[]; rationale: string }
export interface Director {
  /** Il prossimo compito; `null` se non ne trova; `done` se la missione è conclusa. */
  nextTask(view: DirectorView, signal: AbortSignal): DirectorTask | 'done' | null | Promise<DirectorTask | 'done' | null>;
  changeStrategy(view: DirectorView, signal: AbortSignal): DirectorChoice | Promise<DirectorChoice>;
}
export interface Roles { architect: Architect; critic: Critic; director: Director }
