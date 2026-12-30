/**
 * Ripete un registro senza modelli: riapplica ogni delta, rifà ogni scelta e confronta con ciò che è
 * scritto. Se si fornisce `evaluate` rifà anche le misure, che sono la parte lenta.
 */
import { isDeepStrictEqual } from 'node:util';
import { applyLevelOperations, levelHash, type Level } from '@dreamforge/engine-web';
import type { Evaluate } from './evaluate.ts';
import { acceptedOperations, Batch, checkAttempt, concludeAttempt, runFacts } from './policy.ts';
import { decideRun } from './rules.ts';
import { reduce, type KernelEvent, type RunState } from './state.ts';
import type { Store } from './store.ts';

export interface Difference { seq: number; message: string }
export interface ReplayResult { state: RunState; level: Level; events: number; attempts: number; differences: Difference[] }

export function replay(store: Store, runId: string, evaluate?: Evaluate): ReplayResult {
  const stored = store.events(runId);
  const [start] = stored;
  if (start?.event.type !== 'run_started') throw new Error(`esecuzione inesistente o senza inizio: ${runId}`);
  const differences: Difference[] = [];
  const differ = (seq: number, message: string) => { differences.push({ seq, message }); };

  let level = store.level(start.event.level_hash);
  if (levelHash(level) !== start.event.level_hash) differ(start.seq, 'il livello di partenza non corrisponde al suo hash');
  let state = reduce(null, structuredClone(start.event));
  const fold = (event: KernelEvent) => { state = reduce(state, structuredClone(event)); };
  /** Confronta un gruppo di eventi atteso con quelli registrati da `index` in poi, e lo applica. */
  const expect = (index: number, expected: KernelEvent[]): number => {
    expected.forEach((event, offset) => {
      const found = stored[index + offset];
      if (!found || !isDeepStrictEqual(JSON.parse(JSON.stringify(event)), found.event)) differ(found?.seq ?? -1, `atteso ${summary(event)}, trovato ${found ? summary(found.event) : 'niente'}`);
    });
    const updated = expected.find((event) => event.type === 'level_updated');
    if (updated) {
      const next = applyLevelOperations(level, acceptedOperations(state, updated.attempt_id));
      if (next.ok && next.state_hash === updated.level_hash) level = next.level;
      else differ(stored[index]!.seq, `la versione di ${updated.attempt_id} non si ricostruisce`);
    }
    expected.forEach(fold);
    return index + expected.length;
  };

  let index = expect(1, new Batch(state, runId).inheritedDefects(start.event.evaluation).events);
  while (index < stored.length) {
    const { seq, event } = stored[index]!;
    const next = stored[index + 1]?.event;
    const resuming = event.type === 'run_resumed' || event.type === 'run_paused' || (event.type === 'decision' && event.decision.rule_id === 'K8_resume')
      || (event.type === 'task_closed' && event.status === 'aborted' && next?.type === 'run_resumed');
    if (state.attempt?.checked && !resuming && event.type !== 'attempt_reviewed' && event.type !== 'snapshot_taken') {
      const expected = concludeAttempt(state, runId);
      if (expected !== 'review') {
        index = expect(index, expected);
        continue;
      }
      differ(seq, 'manca il parere del Critic');
    }
    if (event.type === 'attempt_checked') {
      const recorded = event.checked;
      const again = checkAttempt(state, level, state.attempt!, evaluate ?? (() => (recorded.ok ? recorded.evaluation : state.evaluation)));
      if (!isDeepStrictEqual(JSON.parse(JSON.stringify(again)), recorded)) differ(seq, `la misura di ${event.attempt_id} non si ripete`);
    }
    if (event.type === 'decision' && /^K[234]_/.test(event.decision.rule_id ?? '')) {
      const rule = decideRun(runFacts(state, { stop: false, over_budget: null }));
      if (rule !== event.decision.rule_id) differ(seq, `atteso ${rule}, trovato ${event.decision.rule_id}`);
    }
    fold(event);
    index++;
  }
  if (levelHash(level) !== state.level_hash) differ(stored.at(-1)!.seq, 'il livello finale non corrisponde al suo hash');
  return { state, level, events: stored.length, attempts: state.counts.attempts, differences };
}

const summary = (event: KernelEvent): string => (event.type === 'decision' ? `${event.decision.rule_id ?? event.decision.decided_by} su ${event.decision.subject}` : event.type);
