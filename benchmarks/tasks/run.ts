/** Fa svolgere i compiti fissi a un Architect e riassume com'è andata. Lo stesso giudice del kernel, lo stesso numero di tentativi per tutti. */
import { type LevelDelta } from '@dreamforge/engine-web';
import type { Architect, ArchitectRequest } from '../../agent-runtime/src/roles/types.ts';
import { mockArchitect } from '../../agent-runtime/src/roles/mock.ts';
import { check, deltaTo, openTask, solution, type Kind, type Task } from './make.ts';

/** Quanti tentativi per compito. Dopo ognuno chi lavora riceve il motivo del rifiuto. */
export const ATTEMPTS = 4;

export interface Outcome {
  task_id: string;
  kind: Kind;
  /** La prima risposta era un delta che si può applicare: la misura «almeno 80%» dei criteri di uscita di M2. */
  applicable_first: boolean;
  accepted: boolean;
  attempts: number;
  /** Quanto del voto perso con il guasto è tornato, da 0 a 1: uno vale la soluzione nota, o meglio. */
  recovered: number;
  why: string[];
  seconds: number;
}

/** Non fa niente: il rivale più banale. */
export const idle: Architect = ({ level, serial }) => deltaTo(level, level, `delta_fermo_${serial}`);
export const SOLVERS: Record<string, Architect> = { fermo: idle, regole: mockArchitect };

export async function solve(task: Task, architect: Architect, { attempts = ATTEMPTS, seed = 1 }: { attempts?: number; seed?: number } = {}): Promise<Outcome> {
  const began = performance.now();
  const opened = openTask(task);
  const { level, defect, start } = opened;
  const findings: string[] = [];
  const target = check(task, opened, deltaTo(level, solution(task), 'delta_nota')).summary!.total;
  const outcome: Outcome = { task_id: task.task_id, kind: task.kind, applicable_first: false, accepted: false, attempts: 0, recovered: 0, why: findings, seconds: 0 };
  while (outcome.attempts < attempts && !outcome.accepted) {
    const serial = ++outcome.attempts;
    const request: ArchitectRequest = {
      level: structuredClone(level), concept: task.concept, focus: task.focus, defect, boldness: 1, playtest: start.playtest,
      // Chi lavora sa che cosa non va, ma non com'era prima: il livello buono non esce mai da qui.
      findings: [`Compito: ${task.goal}`, ...start.blocked_by, ...findings], seed, serial, rules: [],
    };
    let delta: LevelDelta;
    try {
      delta = await architect(request, new AbortController().signal);
    } catch (reason) {
      findings.push(`nessuna risposta: ${reason instanceof Error ? reason.message : String(reason)}`);
      continue;
    }
    const { accepted, rule, problem, summary } = check(task, opened, delta);
    if (serial === 1) outcome.applicable_first = problem === null;
    outcome.accepted = accepted;
    if (accepted) outcome.recovered = target - start.total > 0.01 ? Math.min(1, (summary!.total - start.total) / (target - start.total)) : 1;
    else findings.push(problem ?? ([rule, ...summary!.blocked_by].join(': ')));
  }
  outcome.recovered = Math.round(outcome.recovered * 100) / 100;
  outcome.seconds = Math.round((performance.now() - began) / 100) / 10;
  return outcome;
}

export interface Total { tasks: number; accepted: number; applicable_first: number; recovered: number; attempts: number; by_kind: Record<string, { tasks: number; accepted: number; recovered: number }> }
export function total(outcomes: Outcome[]): Total {
  const share = (pick: (one: Outcome) => number, among = outcomes) => Math.round((among.reduce((sum, one) => sum + pick(one), 0) / Math.max(1, among.length)) * 100) / 100;
  const by_kind: Total['by_kind'] = {};
  for (const kind of new Set(outcomes.map((one) => one.kind))) {
    const same = outcomes.filter((one) => one.kind === kind);
    by_kind[kind] = { tasks: same.length, accepted: share(({ accepted }) => Number(accepted), same), recovered: share(({ recovered }) => recovered, same) };
  }
  return { tasks: outcomes.length, accepted: share(({ accepted }) => Number(accepted)), applicable_first: share(({ applicable_first }) => Number(applicable_first)), recovered: share(({ recovered }) => recovered), attempts: share(({ attempts }) => attempts), by_kind };
}
