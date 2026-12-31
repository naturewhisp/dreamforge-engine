/** Che cosa succede in una cartella di lavoro, letto dal registro del kernel senza toccarlo. */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { reduce, type KernelEvent, type RunState } from '../../agent-runtime/src/kernel/state.ts';

export type Who = 'director' | 'architect' | 'verificatore' | 'critic' | 'kernel';
export interface Entry { at: string; who: Who; text: string }
export interface Version { minutes: number; total: number; why: string }
export interface Work {
  run_id: string;
  mission: string;
  ended: RunState['ended'];
  /** Chi lavora in questo istante. `null` a lavoro finito. */
  now: { who: Who; doing: string } | null;
  last_at: string;
  aspects: Record<string, number>;
  versions: Version[];
  budget: { minutes: { used: number; limit: number }; tasks: { used: number; limit: number } };
  attempts: number;
  parked: number;
  stuck: boolean;
  target: number | null;
  /** I ruoli sono regole programmate, non un modello: chi guarda deve saperlo. */
  simulated: boolean;
  diary: Entry[];
}

const DIARY = 40;
/** Gli aspetti dei giochi di livelli, in parole. Un progetto diverso mostra i nomi che usa lui. */
const ASPECTS: Record<string, string> = { difficulty: 'la difficoltà', variety: 'la varietà', pacing: 'il ritmo', exploration: 'le deviazioni', readability: 'la leggibilità' };
const APPROACH: Record<string, string> = { weakest: 'dall’aspetto più debole', bold: 'modifiche più coraggiose', rotate: 'un aspetto alla volta, a rotazione' };
const ENDINGS: Record<string, string> = { completed: 'obiettivo raggiunto', budget: 'il budget è finito', unreachable: 'nessun altro miglioramento trovato', stopped: 'chiuso da te', error: 'un errore' };
const points = (value: number) => (value * 100).toLocaleString('it', { maximumFractionDigits: 1 });
const lower = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

function doing(state: RunState): Work['now'] {
  if (state.ended) return null;
  const { task, attempt } = state;
  if (attempt?.checked) return { who: 'critic', doing: 'guarda il risultato e decide se corrisponde a ciò che si voleva' };
  if (attempt) return { who: 'verificatore', doing: 'gioca il livello e lo misura' };
  if (task) return { who: 'architect', doing: `prova a migliorare ${ASPECTS[task.focus] ?? task.focus}, tentativo ${task.attempts + 1} di ${state.mandate.budget.max_attempts_per_task}` };
  return { who: 'director', doing: 'sceglie il prossimo compito' };
}

/** Una riga di diario, o `null` se l'evento non interessa a chi guarda. */
function tell(event: KernelEvent, before: RunState | null): Omit<Entry, 'at'> | null {
  switch (event.type) {
    case 'run_started': return { who: 'kernel', text: `Si comincia da un livello che vale ${points(event.evaluation.total)}` };
    case 'run_paused': return { who: 'kernel', text: 'In pausa' };
    case 'run_resumed': return { who: 'kernel', text: 'Si riprende da dove si era' };
    case 'run_ended': return { who: 'kernel', text: `Fine: ${ENDINGS[event.reason] ?? event.reason}` };
    case 'strategy_changed': return { who: 'director', text: `Cambia approccio: ${APPROACH[event.strategy] ?? event.strategy}` };
    case 'task_queued': return { who: 'director', text: `Nuovo compito: ${lower(event.task.goal)}` };
    case 'task_closed': return event.status === 'parked' ? { who: 'director', text: `Mette da parte un compito dopo ${before?.task?.attempts ?? 0} tentativi: ${lower(before?.task?.goal ?? '')}` } : null;
    case 'level_updated': return { who: 'architect', text: `Nuova versione: da ${points(before!.evaluation.total)} a ${points(event.evaluation.total)}` };
    default: return null;
  }
}

const cache = new Map<string, { seq: number; work: Work }>();

/** Se ci sono più esecuzioni racconta l'ultima. `null` se non è mai cominciato niente. */
export function readWork(folder: string): Work | null {
  const file = join(folder, 'studio.sqlite');
  if (!existsSync(file)) return null;
  const db = new DatabaseSync(file, { readOnly: true, timeout: 2000 });
  try {
    const last = db.prepare('SELECT run_id, seq FROM events ORDER BY seq DESC LIMIT 1').get() as { run_id: string; seq: number } | undefined;
    if (!last) return null;
    const known = cache.get(file);
    if (known?.seq === last.seq) return known.work;
    const rows = db.prepare('SELECT type, payload_json, active_ms, created_at FROM events WHERE run_id = ? ORDER BY seq').all(last.run_id) as { type: string; payload_json: string; active_ms: number; created_at: string }[];
    let state: RunState | null = null;
    const diary: Entry[] = [];
    const versions: Version[] = [];
    let simulated = false;
    for (const { type, payload_json, active_ms, created_at } of rows) {
      const event = { type, ...JSON.parse(payload_json) } as KernelEvent;
      const told = tell(event, state);
      if (told) diary.push({ at: created_at, ...told });
      if (event.type === 'run_started') versions.push({ minutes: active_ms / 60_000, total: event.evaluation.total, why: 'il punto di partenza' });
      if (event.type === 'level_updated') versions.push({ minutes: active_ms / 60_000, total: event.evaluation.total, why: improved(state!, event.evaluation.aspects) });
      if (event.type === 'attempt_proposed' && event.delta) simulated = event.delta.author.model_profile_id === 'mock';
      state = reduce(state, event);
    }
    const { mandate, evaluation, counts, ended, parked, changes_without_acceptance } = state!;
    const work: Work = {
      run_id: last.run_id, mission: mandate.mission, ended, now: doing(state!), last_at: rows.at(-1)!.created_at,
      aspects: Object.fromEntries(Object.entries(evaluation.aspects)), versions, attempts: counts.attempts, parked: parked.length, stuck: changes_without_acceptance > 0, target: mandate.targets?.level_score ?? null, simulated,
      budget: { minutes: { used: rows.at(-1)!.active_ms / 60_000, limit: mandate.budget.wall_clock_minutes }, tasks: { used: counts.tasks, limit: mandate.budget.max_tasks } },
      diary: diary.slice(-DIARY).reverse(),
    };
    cache.set(file, { seq: last.seq, work });
    return work;
  } finally {
    db.close();
  }
}

/** L'aspetto cresciuto di più, e quello che ci ha rimesso. */
function improved(before: RunState, after: Record<string, number>): string {
  const changes = Object.entries(after).map(([aspect, value]) => ({ aspect, by: value - (before.evaluation.aspects as Record<string, number>)[aspect]! })).sort((a, b) => b.by - a.by);
  const [best, worst] = [changes[0]!, changes.at(-1)!];
  const name = (aspect: string) => ASPECTS[aspect] ?? aspect;
  if (best.by <= 0) return 'cambia poco in ogni aspetto';
  return `migliora ${name(best.aspect)} di ${points(best.by)}${worst.by < -0.005 ? `, perde ${points(-worst.by)} in un altro aspetto: ${name(worst.aspect)}` : ''}`;
}
