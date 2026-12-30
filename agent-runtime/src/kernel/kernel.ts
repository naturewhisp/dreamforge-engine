/**
 * Il kernel: decide i turni, applica le regole e scrive il registro. Non contiene modelli AI.
 *
 * Ogni passo produce un gruppo di eventi salvato per intero. Se il processo muore, si riprende
 * dall'ultimo gruppo: ciò che un ruolo aveva già risposto non va perso né richiesto di nuovo.
 */
import { applyLevelOperations, levelHash, validateContract, type GameConcept, type Level, type Mandate, type SchemaName } from '@dreamforge/engine-web';
import { NO_RULES, type Rules } from '../../../method/rules.ts';
import type { Photographer } from '../photographer.ts';
import { REGRESSION_TOLERANCE } from '../ratchet.ts';
import { callRole, DEFAULT_LIMITS, Interrupted, type Answer, type CallLimits } from '../roles/call.ts';
import type { DirectorView, Roles } from '../roles/types.ts';
import { engineEvaluate, type Evaluate } from './evaluate.ts';
import { acceptedOperations, attemptId, Batch, changeStrategy, checkAttempt, concludeAttempt, endRun, runFacts, saveMemory } from './policy.ts';
import { decideRun } from './rules.ts';
import { reduce, type KernelEvent, type RunState, type Settings, type Setup } from './state.ts';
import type { Store } from './store.ts';

export interface KernelOptions {
  store: Store;
  roles: Roles;
  evaluate?: Evaluate;
  /** Prepara le immagini per il Critic. Senza, il Critic giudica alla cieca: serve solo alle prove. */
  photographer?: Photographer;
  limits?: CallLimits;
  clock?: () => number;
  /** Vero se la memoria GPU condivisa sta crescendo. */
  memoryGrowing?: () => boolean;
  /** Vero se la persona ha chiesto di chiudere: è definitivo (`K7`). Per fermarsi e riprendere c'è `pause`. */
  stopRequested?: () => boolean;
  /** Quando scatta ci si ferma subito, anche mentre un modello scrive. Si riprende con `Kernel.resume`. */
  pause?: AbortSignal;
  /** Le regole proprie del progetto: i ruoli leggono le guide, il kernel usa le manopole. */
  rules?: Rules;
  /** Con che cosa si misura. Chi riprende con misure diverse deve dirlo. */
  setup?: Setup;
  onEvents?: (events: KernelEvent[], state: RunState) => void;
}

/** Oltre questo vuoto il computer era sospeso: nessun passo tiene fermo il processo così a lungo. */
const ASLEEP_MS = 120_000;
const BEAT_MS = 10_000;

export interface NewRun { run_id: string; mandate: Mandate; concept: GameConcept; level: Level; settings?: Settings }

export class Kernel {
  readonly runId: string;
  private readonly options: Required<Omit<KernelOptions, 'photographer' | 'pause' | 'setup'>> & Pick<KernelOptions, 'photographer' | 'pause' | 'setup'>;
  private current: RunState | null = null;
  private level: Level;
  /** Tempo di lavoro, sessioni precedenti comprese, e ultimo momento in cui lo si è aggiornato. */
  private worked = 0;
  private seenAt: number;

  private constructor(options: KernelOptions, runId: string, level: Level) {
    this.options = {
      evaluate: engineEvaluate(), limits: DEFAULT_LIMITS, clock: Date.now, memoryGrowing: () => false, stopRequested: () => false, onEvents: () => {}, rules: NO_RULES, ...options,
    };
    this.runId = runId;
    this.level = level;
    this.seenAt = this.options.clock();
  }

  get state(): RunState {
    return this.current!;
  }

  static start(options: KernelOptions, { run_id, mandate, concept, level, settings: given = { critic: 'binding' } }: NewRun): Kernel {
    for (const [name, value] of [['mandate', mandate], ['game_concept', concept], ['level', level]] as [SchemaName, unknown][]) {
      const errors = validateContract(name, value);
      if (errors.length > 0) throw new Error(`${name} non valido: ${errors.map(({ path, message }) => `${path} ${message}`).join('; ')}`);
    }
    const kernel = new Kernel(options, run_id, level);
    const settings: Settings = { tolerance: kernel.tolerance, ...given };
    // La base di confronto è il livello stesso: i suoi difetti sono ereditati, non bloccanti.
    const evaluation = kernel.options.evaluate({ level, base: level, concept, max_entities: mandate.limits.max_entities_per_scene, defect: null, current: null });
    if (evaluation.blocked_by.length > 0) throw new Error(`il livello di partenza non è giocabile: ${evaluation.blocked_by.join('; ')}`);
    const hash = levelHash(level);
    const first: KernelEvent = { type: 'run_started', mandate, concept, settings, level_hash: hash, evaluation, ...(options.setup ? { setup: options.setup } : {}) };
    options.store.createRun(run_id);
    kernel.record([first, ...new Batch(reduce(null, first), run_id).inheritedDefects(evaluation).events], [[hash, level]]);
    return kernel;
  }

  /**
   * `K8`: riprende un'esecuzione in pausa o interrotta dall'ultimo gruppo di eventi salvato. Se nel frattempo è cambiato
   * ciò con cui si misura si rifiuta, a meno di `accept_changes`: allora si rimisura il livello corrente e si riparte da lì.
   */
  static resume(options: KernelOptions, runId: string, { accept_changes = false }: { accept_changes?: boolean } = {}): Kernel {
    const stored = options.store.events(runId);
    if (stored.length === 0) throw new Error(`esecuzione inesistente: ${runId}`);
    const state = stored.reduce<RunState | null>((before, { event }) => reduce(before, event), null)!;
    const kernel = new Kernel(options, runId, options.store.level(state.level_hash));
    kernel.current = state;
    kernel.worked = stored.at(-1)!.active_ms;
    if (state.ended) return kernel;
    const { setup } = options;
    const changes = setup && state.setup ? differences(state.setup, setup) : [];
    if (changes.length > 0 && !accept_changes) throw new SetupChanged(changes);
    const batch = new Batch(state, runId).decide({
      subject: runId, outcome: 'resumed', rule_id: 'K8_resume', rationale: `Ripresa dopo l'evento ${stored.at(-1)!.seq}${changes.length > 0 ? `. Misure cambiate, si rimisura: ${changes.join('; ')}` : ''}`, task_id: null,
    });
    if (changes.length > 0) {
      const evaluation = kernel.options.evaluate({ level: kernel.level, base: kernel.level, concept: state.concept, max_entities: state.mandate.limits.max_entities_per_scene, defect: null, current: null });
      if (state.task) batch.add({ type: 'task_closed', task_id: state.task.task_id, status: 'aborted', attempt_id: null });
      batch.add({ type: 'run_resumed', setup: setup!, evaluation, settings: { ...state.settings, tolerance: kernel.tolerance } });
    } else batch.add({ type: 'run_resumed', ...(setup ? { setup } : {}) });
    kernel.record(batch.events);
    return kernel;
  }

  private get tolerance(): number {
    return this.options.rules.knob('regression_tolerance', REGRESSION_TOLERANCE);
  }

  /** Lavora fino alla fine o alla pausa: in pausa `ended` resta `null`. */
  async run(): Promise<RunState> {
    const beat = setInterval(() => this.activeMs(), BEAT_MS);
    beat.unref();
    try {
      while (!this.state.ended) {
        // Senza un respiro tra un passo e l'altro i segnali del sistema non arrivano mai, e Ctrl+C non fa niente.
        await new Promise((next) => { setImmediate(next); });
        if (this.options.pause?.aborted) {
          this.record([{ type: 'run_paused' }]);
          break;
        }
        try {
          await this.step();
        } catch (error) {
          if (!(error instanceof Interrupted)) throw error;
        }
      }
    } finally {
      clearInterval(beat);
    }
    return this.state;
  }

  /** Un passo: al massimo una chiamata a un ruolo o una misura. */
  async step(): Promise<void> {
    const { state } = this;
    if (state.attempt) return state.attempt.checked ? this.conclude() : this.check();
    if (this.options.memoryGrowing() && state.profile !== 'light') return this.record(saveMemory(state, this.runId));
    const rule = decideRun(runFacts(state, { stop: this.options.stopRequested(), over_budget: this.overBudget() }));
    if (rule === 'K2_change_strategy') return this.askStrategy();
    if (rule) return this.record(endRun(state, this.runId, rule, this.explain(rule)));
    if (state.task) return this.propose();
    if (state.queue.length > 0) return this.record([{ type: 'task_opened', task_id: state.queue[0]!.task_id }]);
    return this.askTask();
  }

  private overBudget(): string | null {
    const { mandate: { budget }, counts, task, queue } = this.state;
    if (this.activeMs() >= budget.wall_clock_minutes * 60_000) return 'tempo';
    if (counts.tasks >= budget.max_tasks && !task && queue.length === 0) return 'compiti';
    return this.options.store.sizeMb() + (this.options.photographer?.sizeMb() ?? 0) >= budget.disk_mb ? 'disco' : null;
  }

  private explain(rule: string): string {
    const { evaluation, mandate, empty_requests } = this.state;
    switch (rule) {
      case 'K3_completed': return this.state.director_done ? 'Il Director considera conclusa la missione' : `Voto ${evaluation.total}, obiettivo ${mandate.targets?.level_score}`;
      case 'K4_unreachable': return empty_requests > 0 ? 'Il Director non trova altri compiti' : 'Nessun compito accettato dopo tre cambi di approccio';
      case 'K5_budget': return `Budget esaurito: ${this.overBudget()}`;
      default: return 'Arresto richiesto dalla persona';
    }
  }

  private activeMs(): number {
    const now = this.options.clock();
    const passed = now - this.seenAt;
    this.seenAt = now;
    if (passed > 0 && passed <= ASLEEP_MS) this.worked += passed;
    return this.worked;
  }

  private view(): DirectorView {
    const { concept, evaluation, strategy, counts, parked_in_row } = this.state;
    return { concept, current: evaluation, strategy, tasks_opened: counts.tasks, parked_in_row, rules: this.options.rules.guides('director') };
  }

  private async askTask(): Promise<void> {
    const { roles, limits } = this.options;
    const answer = await callRole((signal) => roles.director.nextTask(this.view(), signal), () => null, limits, this.options.pause);
    if (!answer.ok || answer.value === null) return this.record([{ type: 'director_answered', answer: 'none' }]);
    if (answer.value === 'done') return this.record([{ type: 'director_answered', answer: 'done' }]);
    this.record(new Batch(this.state, this.runId).queue({ ...answer.value, defect: null }).events);
  }

  private async askStrategy(): Promise<void> {
    const { roles, limits } = this.options;
    const answer = await callRole((signal) => roles.director.changeStrategy(this.view(), signal), ({ discarded }) => (discarded.length > 0 ? null : 'mancano le alternative scartate'), limits, this.options.pause);
    this.record(changeStrategy(this.state, this.runId, answer.ok ? answer.value : null));
  }

  private async propose(): Promise<void> {
    const { roles, limits } = this.options;
    const { state } = this;
    const task = state.task!;
    const serial = state.counts.attempts + 1;
    const answer = await callRole((signal) => roles.architect({
      level: structuredClone(this.level), concept: state.concept, focus: task.focus, defect: task.defect, boldness: task.boldness, playtest: state.evaluation.playtest,
      findings: [...task.findings], seed: state.mandate.seed, serial, rules: this.options.rules.guides('architect'),
    }, signal), contractProblem('level_delta'), limits, this.options.pause);
    this.record([{ type: 'attempt_proposed', attempt_id: attemptId(state), task_id: task.task_id, delta: answer.ok ? answer.value : null, problem: errorOf(answer) }]);
  }

  private check(): void {
    const attempt = this.state.attempt!;
    this.record([{ type: 'attempt_checked', attempt_id: attempt.attempt_id, checked: checkAttempt(this.state, this.level, attempt, this.options.evaluate) }]);
  }

  private async conclude(): Promise<void> {
    const { state } = this;
    const events = concludeAttempt(state, this.runId);
    if (events !== 'review') {
      const updated = events.find((event) => event.type === 'level_updated');
      if (!updated) return this.record(events);
      const next = this.rebuild(updated.attempt_id);
      this.record(events, [[updated.level_hash, next]]);
      this.level = next;
      return;
    }
    const { roles, limits, photographer } = this.options;
    const { attempt_id, snapshot } = state.attempt!;
    if (photographer && snapshot === undefined) return this.takePictures(photographer, attempt_id);
    const directory = snapshot && photographer ? photographer.folder(this.runId, attempt_id) : null;
    const answer = await callRole(
      (signal) => roles.critic({ attempt_id, concept: state.concept, goal: state.task!.goal, snapshot: snapshot ?? null, directory, rules: this.options.rules.guides('critic') }, signal),
      (critique) => contractProblem('critique_report')(critique) ?? (snapshot && critique.snapshot_id !== snapshot.snapshot_id ? `riguarda ${critique.snapshot_id}, non ${snapshot.snapshot_id}` : null), limits, this.options.pause,
    );
    this.record([{ type: 'attempt_reviewed', attempt_id, critique: answer.ok ? answer.value : null }]);
  }

  /** Le immagini si fanno solo per le versioni che arrivano al Critic, e si salvano prima di interpellarlo. */
  private async takePictures(photographer: Photographer, attempt_id: string): Promise<void> {
    const checked = this.state.attempt!.checked!;
    const passages = checked.ok ? (checked.evaluation.playtest?.edges ?? []) : [];
    const answer = await callRole(() => photographer.take({ run_id: this.runId, attempt_id, level: this.rebuild(attempt_id), passages }), contractProblem('snapshot'), { ...this.options.limits, retries: 0 }, this.options.pause);
    this.record([{ type: 'snapshot_taken', attempt_id, snapshot: answer.ok ? answer.value : null, problem: errorOf(answer) }]);
  }

  private rebuild(attemptId: string): Level {
    const result = applyLevelOperations(this.level, acceptedOperations(this.state, attemptId));
    if (!result.ok) throw new Error(`il tentativo ${attemptId} non si riapplica: ${result.error.message}`);
    return result.level;
  }

  /** Salva, poi aggiorna lo stato: se il salvataggio fallisce lo stato resta quello di prima. */
  private record(events: KernelEvent[], levels: [string, Level][] = []): void {
    this.options.store.append(this.runId, events, this.activeMs(), levels);
    for (const event of events) this.current = reduce(this.current, structuredClone(event));
    this.options.onEvents(events, this.state);
  }
}

/** Si riprende con regole, modello o numero di prove diversi da prima. */
export class SetupChanged extends Error {
  readonly changes: string[];
  constructor(changes: string[]) {
    super(`le misure sono cambiate da quando il lavoro è cominciato: ${changes.join('; ')}`);
    this.changes = changes;
  }
}
const differences = (before: Setup, now: Setup): string[] =>
  [...new Set([...Object.keys(before), ...Object.keys(now)])].filter((name) => before[name] !== now[name]).map((name) => `${name}: era ${before[name] ?? 'assente'}, ora è ${now[name] ?? 'assente'}`);

const errorOf = (answer: Answer<unknown>): string | null => (answer.ok ? null : answer.error);
const contractProblem = (name: SchemaName) => (value: unknown): string | null => {
  const errors = validateContract(name, value);
  return errors.length === 0 ? null : errors.slice(0, 3).map(({ path, message }) => `${path || '/'} ${message}`).join('; ');
};
