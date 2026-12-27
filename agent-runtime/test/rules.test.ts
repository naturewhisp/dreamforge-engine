import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bestCandidate, closeAttempt, decideRun, type AttemptFacts, type RunFacts } from '../src/kernel/rules.ts';

const good: AttemptFacts = { applied: true, seen: false, blocked: false, judgement: 'Q1_improved', unknowns: false, review: { verdict: 'approve', severities: [] }, critic: 'binding' };
const reject = (...severities: ('low' | 'medium' | 'high')[]) => ({ review: { verdict: 'reject' as const, severities } });

const attempts: [name: string, facts: Partial<AttemptFacts>, expected: ReturnType<typeof closeAttempt>][] = [
  ['un delta non applicabile', { applied: false, seen: true, blocked: true }, { rule: 'R1_invalid', candidate: false }],
  ['uno stato già visto', { seen: true, blocked: true }, { rule: 'R2_cycle', candidate: false }],
  ['un difetto bloccante, senza disturbare il Critic', { blocked: true, review: 'pending' }, { rule: 'R3_hard_fail', candidate: false }],
  ['un aspetto peggiorato, senza disturbare il Critic', { judgement: 'Q3_regression', review: 'pending' }, { rule: 'Q3_regression', candidate: false }],
  ['nessun guadagno, senza disturbare il Critic', { judgement: 'Q4_no_gain', review: 'pending' }, { rule: 'Q4_no_gain', candidate: false }],
  ['una versione migliore non ancora vista dal Critic', { review: 'pending' }, 'review'],
  ['tutto a posto', {}, { rule: 'R4_accept', candidate: true }],
  ['un dubbio del verificatore', { unknowns: true }, { rule: 'R6_reservations', candidate: true }],
  ['il Critic che non risponde', { review: 'no_response' }, { rule: 'R6_reservations', candidate: true }],
  ['rilievi lievi', reject('low', 'medium'), { rule: 'R5_revise', candidate: true }],
  ['un rilievo grave', reject('low', 'high'), { rule: 'R5_revise', candidate: false }],
  ['un rilievo grave, con il Critic consultivo', { ...reject('high'), critic: 'advisory' }, { rule: 'R4_accept', candidate: true }],
  ['un dubbio, con il Critic consultivo', { unknowns: true, critic: 'advisory' }, { rule: 'R6_reservations', candidate: true }],
];
for (const [name, facts, expected] of attempts) {
  test(`tentativo: ${name}`, () => assert.deepEqual(closeAttempt({ ...good, ...facts }), expected));
}

test('tra i candidati vince quello con meno rilievi e, a parità, il più vecchio', () => {
  assert.equal(bestCandidate([{ attempt_id: 'a', findings: 2 }, { attempt_id: 'b', findings: 1 }, { attempt_id: 'c', findings: 1 }])?.attempt_id, 'b');
  assert.equal(bestCandidate([]), null);
});

const quiet: RunFacts = { stop: false, over_budget: null, target_reached: false, director_done: false, parked_in_row: 0, changes_without_acceptance: 0, empty_requests: 0 };
const runs: [name: string, facts: Partial<RunFacts>, rule: string | null][] = [
  ['niente da segnalare', { parked_in_row: 4, changes_without_acceptance: 3 }, null],
  ['l’arresto vince su tutto', { stop: true, over_budget: 'tempo', target_reached: true }, 'K7_stop'],
  ['l’obiettivo raggiunto vale anche a budget finito', { over_budget: 'tempo', target_reached: true }, 'K3_completed'],
  ['il Director dichiara conclusa la missione', { director_done: true }, 'K3_completed'],
  ['budget finito', { over_budget: 'compiti', parked_in_row: 5 }, 'K5_budget'],
  ['cinque compiti parcheggiati di fila', { parked_in_row: 5 }, 'K2_change_strategy'],
  ['tre cambi di approccio inutili', { parked_in_row: 5, changes_without_acceptance: 3 }, 'K4_unreachable'],
  ['il Director non trova compiti', { empty_requests: 3 }, 'K4_unreachable'],
];
for (const [name, facts, rule] of runs) test(`esecuzione: ${name}`, () => assert.equal(decideRun({ ...quiet, ...facts }), rule));
