import assert from 'node:assert/strict';
import { test } from 'node:test';
import { levelHash, validateContract, type Decision } from '@dreamforge/engine-web';
import { Kernel, type KernelOptions } from '../src/kernel/kernel.ts';
import { replay } from '../src/kernel/replay.ts';
import { reduce, type KernelEvent, type RunState } from '../src/kernel/state.ts';
import type { Store } from '../src/kernel/store.ts';
import { mockArchitect, mockCritic, mockDirector } from '../src/roles/mock.ts';
import type { Architect, Critic } from '../src/roles/types.ts';
import { concept, mandate, memoryStore, newRun, options, quickEvaluate, startLevel } from './kernel_helpers.ts';

const decisions = (store: Store): Decision[] => store.events('run_0001').flatMap(({ event }) => (event.type === 'decision' ? [event.decision] : []));
const rules = (store: Store): (string | null)[] => decisions(store).map(({ rule_id }) => rule_id);
const count = (store: Store, rule: string): number => rules(store).filter((id) => id === rule).length;
const finish = async (over: Parameters<typeof options>[1] = {}, run = newRun()) => {
  const store = memoryStore();
  const state = await Kernel.start(options(store, over), run).run();
  return { store, state };
};
const never = () => new Promise<never>(() => {});
const quickLimits = { timeout_ms: 5, retries: 1 };

test('un’esecuzione migliora il livello e finisce col budget, e ogni decisione rispetta il contratto', async () => {
  const { store, state } = await finish();
  assert.equal(state.ended, 'budget');
  assert.ok(state.versions.length > 2, `${state.versions.length} versioni`);
  const totals = state.versions.map(({ total }) => total);
  assert.deepEqual(totals, [...totals].sort((a, b) => a - b), 'il voto non scende mai');
  for (const decision of decisions(store)) assert.deepEqual(validateContract('decision', decision), [], JSON.stringify(decision));
  assert.deepEqual(decisions(store).map(({ decision_id }) => decision_id), decisions(store).map((_, index) => `dec_${String(index + 1).padStart(4, '0')}`));
  assert.equal(levelHash(store.level(state.level_hash)), state.level_hash);
});

test('il Critic vede solo versioni che il resto delle regole terrebbe', async () => {
  let asked = 0;
  const critic: Critic = (request, signal) => { asked++; return mockCritic()(request, signal); };
  const { store } = await finish({ roles: { critic } });
  assert.equal(asked, count(store, 'R4_accept'));
  assert.ok(count(store, 'Q3_regression') + count(store, 'Q4_no_gain') + count(store, 'R3_hard_fail') > 0);
});

test('R1: un delta che non si applica consuma un tentativo e l’errore torna all’Architect', async () => {
  const seen: string[][] = [];
  const architect: Architect = (request) => { seen.push(request.findings); return { ...mockArchitect(request), base_state_hash: `sha256:${'0'.repeat(64)}` }; };
  const { store } = await finish({ roles: { architect } }, newRun({ mandate: mandate({ max_tasks: 1, max_attempts_per_task: 3 }) }));
  assert.deepEqual([count(store, 'R1_invalid'), count(store, 'R7_park')], [3, 1]);
  assert.deepEqual(seen.map(({ length }) => length), [0, 1, 2]);
  assert.match(seen[1]![0]!, /stale_base/);
});

test('R1: un Architect che non risponde, o risponde male, non blocca l’esecuzione', async () => {
  let calls = 0;
  const architect: Architect = () => { calls++; return calls % 2 ? never() : ({ nonsense: true } as never); };
  const { store, state } = await finish({ roles: { architect }, limits: quickLimits }, newRun({ mandate: mandate({ max_tasks: 1, max_attempts_per_task: 2 }) }));
  assert.deepEqual([state.ended, calls, count(store, 'R1_invalid')], ['budget', 4, 2]);
});

test('R1: solo l’Architect può modificare il livello', async () => {
  const architect: Architect = (request) => ({ ...mockArchitect(request), author: { role: 'critic', model_profile_id: 'mock', prompt_version_id: 'x_1' } });
  const { store } = await finish({ roles: { architect } }, newRun({ mandate: mandate({ max_tasks: 1, max_attempts_per_task: 1 }) }));
  assert.match(decisions(store).find(({ rule_id }) => rule_id === 'R1_invalid')!.rationale, /il ruolo critic non può/);
});

test('R2: riproporre un livello già visto è un ciclo, e non si rimisura', async () => {
  let measured = 0;
  const architect: Architect = (request) => mockArchitect({ ...request, serial: 1 });
  const { store } = await finish({ roles: { architect, critic: mockCritic(() => 'high') }, evaluate: (request) => { measured++; return quickEvaluate(request); } }, newRun({ mandate: mandate({ max_tasks: 1, max_attempts_per_task: 3 }) }));
  assert.deepEqual([count(store, 'R2_cycle'), measured], [2, 2]);
});

test('R3: un difetto nuovo blocca senza chiamare il Critic', async () => {
  const architect: Architect = (request) => ({ ...mockArchitect(request), rule_operations: [], scene_operations: [{ op: 'translate', entity_id: 'goal_01', axis: 'y', value: 1 }] });
  const { store } = await finish({ roles: { architect, critic: () => assert.fail('Critic chiamato') } }, newRun({ mandate: mandate({ max_tasks: 1, max_attempts_per_task: 1 }) }));
  assert.match(decisions(store).find(({ rule_id }) => rule_id === 'R3_hard_fail')!.rationale, /support/);
});

test('R5 e R6: con soli rilievi lievi si riprova, poi si accetta con riserva', async () => {
  const { store, state } = await finish({ roles: { critic: mockCritic(() => 'low') } }, newRun({ mandate: mandate({ max_tasks: 6, max_attempts_per_task: 6 }) }));
  assert.ok(count(store, 'R5_revise') > 0 && count(store, 'R6_reservations') > 0, String(rules(store)));
  assert.equal(count(store, 'R4_accept'), 0);
  assert.ok(state.versions.length > 1);
  assert.equal(store.db.prepare('SELECT count(*) n FROM approved_transitions').get()!.n, 0, 'con riserva non entra nel materiale di studio');
});

test('R7: un rilievo grave impedisce l’accettazione', async () => {
  const { store, state } = await finish({ roles: { critic: mockCritic(() => 'high') } }, newRun({ mandate: mandate({ max_tasks: 3 }) }));
  assert.deepEqual([state.versions.length, count(store, 'R7_park')], [1, 3]);
});

test('R6: se il Critic non risponde si accetta con riserva', async () => {
  const { store } = await finish({ roles: { critic: never }, limits: quickLimits }, newRun({ mandate: mandate({ max_tasks: 2 }) }));
  assert.ok(count(store, 'R6_reservations') > 0);
  assert.match(decisions(store).find(({ rule_id }) => rule_id === 'R6_reservations')!.rationale, /non ha risposto/);
});

test('col Critic consultivo i rilievi si registrano ma non fermano', async () => {
  const { store } = await finish({ roles: { critic: mockCritic(() => 'high') } }, newRun({ settings: { critic: 'advisory' } }));
  assert.ok(count(store, 'R4_accept') > 0);
});

test('K1: un difetto già presente diventa un compito, si corregge senza alzare il voto e una volta sola', async () => {
  const level = startLevel();
  level.scene.entities.find(({ id }) => id === 'goal_01')!.transform.position[1] += 0.5;
  const architect: Architect = (request) => (request.defect
    ? { ...mockArchitect(request), rule_operations: [], scene_operations: [{ op: 'translate', entity_id: request.defect.entity_id, axis: 'y', value: -0.5 }] }
    : mockArchitect(request));
  const { store, state } = await finish({ roles: { architect } }, newRun({ level, mandate: mandate({ max_tasks: 2 }) }));
  assert.equal(count(store, 'K1_inherited_defect'), 1);
  assert.equal(state.versions[1]!.total, state.versions[0]!.total);
  assert.deepEqual(state.evaluation.inherited, []);
});

test('K2 e K4: dopo cinque compiti falliti si cambia approccio, dopo tre cambi inutili si smette', async () => {
  const { store, state } = await finish({ roles: { critic: mockCritic(() => 'high') } }, newRun({ mandate: mandate({ max_attempts_per_task: 1 }) }));
  assert.equal(state.ended, 'unreachable');
  assert.deepEqual([count(store, 'K2_change_strategy'), count(store, 'K4_unreachable'), state.parked.length], [3, 1, 20]);
  const chosen = decisions(store).filter(({ decided_by }) => decided_by === 'director');
  assert.deepEqual(chosen.map(({ subject }) => subject), ['bold', 'rotate', 'weakest']);
  assert.ok(chosen.every(({ alternatives }) => alternatives.length > 0));
});

test('K3: l’esecuzione finisce appena il voto richiesto è raggiunto', async () => {
  const { state } = await finish({}, newRun({ mandate: mandate({}, { level_score: 0.5 }) }));
  assert.equal(state.ended, 'completed');
  assert.ok(state.evaluation.total >= 0.5 && state.versions.at(-2)!.total < 0.5);
});

test('K3 e K4: il Director può concludere la missione, o non trovare più compiti', async () => {
  const director = (answer: 'done' | null) => ({ ...mockDirector, nextTask: () => answer });
  assert.equal((await finish({ roles: { director: director('done') } })).state.ended, 'completed');
  assert.equal((await finish({ roles: { director: director(null) } })).state.ended, 'unreachable');
});

test('K5: il tempo conta solo il lavoro, e l’arresto è ordinato', async () => {
  let now = 0;
  const { store, state } = await finish({ clock: () => (now += 20_000) }, newRun({ mandate: mandate({ wall_clock_minutes: 5 }) }));
  assert.equal(state.ended, 'budget');
  assert.equal(state.task, null);
  assert.match(decisions(store).at(-1)!.rationale, /tempo/);
});

test('K6: se la memoria cresce si alleggerisce il modello, al massimo due volte', async () => {
  const { store, state } = await finish({ memoryGrowing: () => true }, newRun({ mandate: mandate({ max_tasks: 2 }) }));
  assert.deepEqual([state.profile, count(store, 'K6_memory')], ['light', 2]);
});

test('K7: la persona può fermare tutto, e il compito aperto risulta interrotto', async () => {
  let steps = 0;
  const { store, state } = await finish({ stopRequested: () => steps++ > 6 });
  assert.equal(state.ended, 'stopped');
  assert.equal(store.db.prepare("SELECT count(*) n FROM tasks WHERE status = 'open'").get()!.n, 0);
});

test('il registro è in sola aggiunta', async () => {
  const { store } = await finish({}, newRun({ mandate: mandate({ max_tasks: 1 }) }));
  assert.throws(() => store.db.exec("UPDATE events SET type = 'x'"), /sola aggiunta/);
  assert.throws(() => store.db.exec('DELETE FROM events'), /sola aggiunta/);
});

test('se il salvataggio di un gruppo fallisce non ne resta traccia', () => {
  const store = memoryStore();
  store.createRun('run_0001');
  const broken = { type: 'run_ended', reason: 'inventata' } as unknown as KernelEvent;
  assert.throws(() => store.append('run_0001', [{ type: 'run_resumed' }, broken], 0));
  assert.deepEqual(store.events('run_0001'), []);
});

/** Lascia passare `allowed` salvataggi, poi si comporta come un processo che muore. */
function mortal(store: Store, allowed: number): Store {
  let writes = 0;
  return new Proxy(store, {
    get(target, name) {
      const value = Reflect.get(target, name, target);
      if (typeof value !== 'function') return value;
      if (name !== 'append') return value.bind(target);
      return (...args: Parameters<Store['append']>) => { if (writes++ >= allowed) throw new Error('processo interrotto'); return target.append(...args); };
    },
  });
}
const essential = (store: Store): string[] => store.events('run_0001')
  .filter(({ event }) => event.type !== 'run_resumed' && !(event.type === 'decision' && event.decision.rule_id === 'K8_resume'))
  .map(({ event }) => JSON.stringify(event.type === 'decision' ? { ...event.decision, decision_id: '' } : event));

test('interrotto dopo ogni possibile salvataggio e ripreso, arriva allo stesso identico risultato', async () => {
  const run = () => newRun({ mandate: mandate({ max_tasks: 5 }) });
  const { store: whole, state } = await finish({}, run());
  const groups = countGroups(await (async () => { const saved: KernelEvent[][] = []; const store = memoryStore(); await Kernel.start({ ...options(store), onEvents: (events) => saved.push(events) }, run()).run(); return saved; })());
  assert.ok(groups > 40, `${groups} gruppi`);
  for (let allowed = 1; allowed < groups; allowed++) {
    const store = memoryStore();
    await assert.rejects(async () => { await Kernel.start(options(mortal(store, allowed)), run()).run(); }, /processo interrotto/);
    const resumed = await Kernel.resume(options(store), 'run_0001').run();
    assert.equal(resumed.level_hash, state.level_hash, `interrotto dopo ${allowed}`);
    assert.deepEqual(essential(store), essential(whole), `interrotto dopo ${allowed}`);
    assert.deepEqual(replay(store, 'run_0001', quickEvaluate).differences, [], `interrotto dopo ${allowed}`);
  }
});
const countGroups = (groups: KernelEvent[][]): number => groups.length;

test('alla ripresa non si richiede ciò che un ruolo aveva già risposto', async () => {
  const store = memoryStore();
  const calls = { architect: 0 };
  const roles: Partial<KernelOptions['roles']> = { architect: (request) => { calls.architect++; return mockArchitect(request); } };
  // Quattro salvataggi: inizio, compito in coda, compito aperto, proposta.
  await assert.rejects(async () => { await Kernel.start(options(mortal(store, 4), { roles }), newRun({ mandate: mandate({ max_tasks: 1, max_attempts_per_task: 1 }) })).run(); });
  assert.equal(calls.architect, 1);
  await Kernel.resume(options(store, { roles }), 'run_0001').run();
  assert.equal(calls.architect, 1);
});

test('la ripetizione ricostruisce lo stato finale e si accorge di un registro alterato', async () => {
  const { store, state } = await finish();
  const again = replay(store, 'run_0001', quickEvaluate);
  assert.deepEqual(again.differences, []);
  assert.deepEqual(again.state, state);
  assert.equal(levelHash(again.level), state.level_hash);

  store.db.exec('DROP TRIGGER events_no_update');
  const alter = (type: string, from: string, to: string) => {
    const row = store.db.prepare('SELECT seq, payload_json FROM events WHERE type = ? AND payload_json LIKE ? ORDER BY seq LIMIT 1').get(type, `%${from}%`)!;
    store.db.prepare('UPDATE events SET payload_json = ? WHERE seq = ?').run(String(row.payload_json).replace(from, to), row.seq!);
    const { differences } = replay(store, 'run_0001');
    store.db.prepare('UPDATE events SET payload_json = ? WHERE seq = ?').run(row.payload_json!, row.seq!);
    return differences;
  };
  assert.ok(alter('decision', '"rule_id":"R4_accept"', '"rule_id":"R6_reservations"').length > 0, 'regola cambiata');
  assert.ok(alter('attempt_proposed', '"op":"set_position"', '"op":"set_scale"').length > 0, 'delta cambiato');
  assert.deepEqual(replay(store, 'run_0001').differences, []);
});

test('200 proposte consecutive senza errori', async () => {
  const { store, state } = await finish({}, newRun({ mandate: mandate({ max_tasks: 1000, max_attempts_per_task: 8 }) }));
  assert.ok(state.counts.attempts >= 200, `${state.counts.attempts} tentativi`);
  assert.deepEqual(replay(store, 'run_0001').differences, []);
});

test('un difetto che non si riesce a correggere resta un solo compito, anche se altri vengono accettati', async () => {
  const level = startLevel();
  level.scene.entities.find(({ id }) => id === 'goal_01')!.transform.position[1] += 0.5;
  // Costruisce sul livello com'è, traguardo sospeso compreso: il difetto resta ereditato.
  const architect: Architect = (request) => ({
    ...mockArchitect(request), rule_operations: [],
    scene_operations: [{ op: 'add_entity', entity: { ...request.level.scene.entities[0]!, id: `platform_${20 + request.serial}`, transform: { ...request.level.scene.entities[0]!.transform, position: [0, -1.5, 20 * request.serial] } } }],
  });
  const { store, state } = await finish({ roles: { architect } }, newRun({ level, mandate: mandate({ max_tasks: 5, max_attempts_per_task: 1 }) }));
  assert.ok(state.versions.length > 2, 'altre versioni accettate');
  assert.equal(state.evaluation.inherited.length, 1);
  assert.equal(count(store, 'K1_inherited_defect'), 1);
});

test('con un solo tentativo `R5` non si applica mai', async () => {
  const { store } = await finish({ roles: { critic: mockCritic(() => 'low') } }, newRun({ mandate: mandate({ max_tasks: 8, max_attempts_per_task: 1 }) }));
  assert.ok(count(store, 'R6_reservations') > 0);
  assert.equal(count(store, 'R5_revise'), 0);
});

test('alla ripresa il tempo di lavoro riparte da dov’era, e la pausa non conta', async () => {
  const store = memoryStore();
  let now = 0;
  const run = newRun({ mandate: mandate({ wall_clock_minutes: 10 }) });
  await assert.rejects(async () => { await Kernel.start(options(mortal(store, 20), { clock: () => (now += 1000) }), run).run(); });
  const before = store.events('run_0001').at(-1)!.active_ms;
  assert.ok(before > 10_000);
  now += 86_400_000;
  await Kernel.resume(options(store, { clock: () => (now += 1000) }), 'run_0001').run();
  const times = store.events('run_0001').map(({ active_ms }) => active_ms);
  assert.deepEqual(times, [...times].sort((a, b) => a - b), 'il tempo non torna indietro');
  assert.ok(times.at(-1)! < 600_000 + 60_000, 'la pausa di un giorno non conta');
});

test('un compito accettato azzera i fallimenti, e il massimo di un aspetto non scende mai', () => {
  const evaluation = (variety: number) => ({ ...quickEvaluate({ level: startLevel(), base: startLevel(), concept, max_entities: 200, defect: null, current: null }), aspects: { difficulty: 0.5, variety, pacing: 0.5, exploration: 0.5, readability: 0.5 } });
  const task = (task_id: string): KernelEvent[] => [{ type: 'task_queued', task: { task_id, goal: 'Prova', focus: 'variety', boldness: 1, defect: null } }, { type: 'task_opened', task_id }];
  const events: KernelEvent[] = [
    { type: 'run_started', mandate: mandate(), concept, settings: { critic: 'binding' }, level_hash: 'sha256:0', evaluation: evaluation(0.6) },
    { type: 'strategy_changed', strategy: 'bold' },
    ...task('task_0001'), { type: 'task_closed', task_id: 'task_0001', status: 'parked', attempt_id: null },
    ...task('task_0002'), { type: 'task_closed', task_id: 'task_0002', status: 'accepted', attempt_id: 'att_0001' },
    { type: 'level_updated', level_hash: 'sha256:1', evaluation: evaluation(0.59), attempt_id: 'att_0001' },
  ];
  const states = events.reduce<RunState[]>((all, event) => [...all, structuredClone(reduce(all.at(-1) ? structuredClone(all.at(-1)!) : null, event))], []);
  assert.deepEqual([states[4]!.parked_in_row, states[4]!.changes_without_acceptance], [1, 1]);
  assert.deepEqual([states[7]!.parked_in_row, states[7]!.changes_without_acceptance], [0, 0]);
  assert.equal(states.at(-1)!.best.variety, 0.6);
});
