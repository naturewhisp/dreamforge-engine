/** Fermare e riprendere una sessione di agenti (ADR-034): una pausa non deve costare niente, e niente deve rovinare il registro. */
import assert from 'node:assert/strict';
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { Kernel } from '../src/kernel/kernel.ts';
import { Lease } from '../src/kernel/lease.ts';
import { replay } from '../src/kernel/replay.ts';
import { mockArchitect } from '../src/roles/mock.ts';
import { concept, mandate, memoryStore, newRun, options, quickEvaluate } from './kernel_helpers.ts';

const folder = mkdtempSync(join(tmpdir(), 'pausa-'));
after(() => rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }));
const run = () => newRun({ mandate: mandate({ max_tasks: 5 }) });
const soon = (ms: number) => new Promise((done) => { setTimeout(done, ms); });

test('in pausa e ripreso, a ogni passo possibile, arriva allo stesso livello e il registro si ripete', async () => {
  const whole = memoryStore();
  const { level_hash } = await Kernel.start(options(whole), run()).run();
  let paused = 0;
  for (let steps = 1; steps < 60; steps += 3) {
    const store = memoryStore();
    const pause = new AbortController();
    let done = 0;
    const kernel = Kernel.start(options(store, { pause: pause.signal, onEvents: () => { if (++done === steps) pause.abort(); } }), run());
    const state = await kernel.run();
    if (state.ended) continue;
    paused++;
    assert.equal(store.events('run_0001').at(-1)!.event.type, 'run_paused');
    const resumed = await Kernel.resume(options(store), 'run_0001').run();
    assert.equal(resumed.level_hash, level_hash, `pausa dopo ${steps}`);
    assert.equal(resumed.counts.attempts, whole.events('run_0001').filter(({ event }) => event.type === 'attempt_proposed').length);
    assert.deepEqual(replay(store, 'run_0001', quickEvaluate).differences, [], `pausa dopo ${steps}`);
  }
  assert.ok(paused >= 10, `${paused} pause`);
});

test('la pausa non aspetta un modello che sta ancora scrivendo, e non gli conta un tentativo', async () => {
  const store = memoryStore();
  const pause = new AbortController();
  let released = false;
  const roles = { architect: (_: unknown, signal: AbortSignal) => new Promise<never>((_, reject) => { signal.addEventListener('abort', () => { released = true; reject(new Error('interrotto')); }); }) };
  const kernel = Kernel.start(options(store, { roles: roles as never, pause: pause.signal, limits: { timeout_ms: 60_000, retries: 2 } }), run());
  setTimeout(() => pause.abort(), 50);
  const started = Date.now();
  const state = await kernel.run();
  assert.ok(Date.now() - started < 5_000);
  assert.equal(released, true, 'il modello viene avvisato, così libera la scheda grafica');
  assert.deepEqual([state.ended, state.counts.attempts], [null, 0]);
  let calls = 0;
  const resumed = await Kernel.resume(options(store, { roles: { architect: (request) => { calls++; return mockArchitect(request); } } }), 'run_0001').run();
  assert.ok(calls > 0 && resumed.counts.attempts === calls);
});

test('un segnale arriva anche se i ruoli rispondono all’istante', async () => {
  const pause = new AbortController();
  const kernel = Kernel.start(options(memoryStore(), { pause: pause.signal }), newRun({ mandate: mandate({ max_tasks: 1000 }) }));
  // Un segnale del sistema passa da qui: se il ciclo non lascia mai respirare Node, non arriva.
  setImmediate(() => pause.abort());
  assert.equal((await kernel.run()).ended, null);
});

test('il computer in sospensione non consuma il tempo di lavoro', async () => {
  let now = 0;
  const store = memoryStore();
  let steps = 0;
  const kernel = Kernel.start(options(store, { clock: () => (now += 1000), onEvents: () => { if (++steps === 8) now += 9 * 3_600_000; } }), newRun({ mandate: mandate({ wall_clock_minutes: 60, max_tasks: 5 }) }));
  assert.notEqual((await kernel.run()).evaluation, null);
  assert.ok(store.events('run_0001').at(-1)!.active_ms < 3_600_000, 'nove ore di sospensione');
});

test('chi riprende con misure diverse deve dirlo, e allora si rimisura da dove si era', async () => {
  const store = memoryStore();
  const pause = new AbortController();
  let done = 0;
  await Kernel.start(options(store, { setup: { trials: 4 }, pause: pause.signal, onEvents: () => { if (++done === 12) pause.abort(); } }), run()).run();
  assert.throws(() => Kernel.resume(options(store, { setup: { trials: 32 } }), 'run_0001'), /trials: era 4, ora è 32/);
  assert.equal(store.events('run_0001').at(-1)!.event.type, 'run_paused', 'chiedere e basta non scrive niente');
  let measured = 0;
  const other = (request: Parameters<typeof quickEvaluate>[0]) => { measured++; return quickEvaluate(request); };
  const kernel = Kernel.resume(options(store, { setup: { trials: 32 }, evaluate: other }), 'run_0001', { accept_changes: true });
  assert.equal(measured, 1, 'il livello corrente si rimisura con le misure nuove');
  assert.deepEqual([kernel.state.task, kernel.state.attempt, kernel.state.setup], [null, null, { trials: 32 }]);
  await kernel.run();
  assert.deepEqual(replay(store, 'run_0001').differences, []);
  assert.doesNotThrow(() => Kernel.resume(options(store, { setup: { trials: 32 } }), 'run_0001'));
});

test('una cartella ha un solo padrone, e se il padrone muore si libera da sola', async () => {
  const place = join(folder, 'padrone');
  mkdirSync(place);
  const lease = Lease.take(place)!;
  assert.ok(lease);
  assert.equal(Lease.take(place), null);
  lease.release();
  const again = Lease.take(place)!;
  assert.ok(again);
  again.release();
  const holder = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', '--input-type=module', '-e', `const { Lease } = await import(${JSON.stringify(new URL('../src/kernel/lease.ts', import.meta.url).href)}); Lease.take(${JSON.stringify(place)}); console.log('preso'); setInterval(() => {}, 1000);`], { stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((ready) => holder.stdout!.once('data', ready));
  assert.equal(Lease.take(place), null);
  const gone = new Promise((done) => holder.on('exit', done));
  holder.kill('SIGKILL');
  await gone;
  let freed: Lease | null = null;
  for (let tries = 0; tries < 50 && !freed; tries++) { freed = Lease.take(place); if (!freed) await soon(100); }
  assert.ok(freed, 'libera dopo la morte del padrone');
  freed!.release();
});

const studio = fileURLToPath(new URL('../src/studio.ts', import.meta.url));
writeFileSync(join(folder, 'concept.json'), JSON.stringify(concept));
writeFileSync(join(folder, 'mandate.json'), JSON.stringify(mandate({ max_tasks: 14, max_attempts_per_task: 3 })));
const command = (out: string, ...more: string[]) => ['--disable-warning=ExperimentalWarning', studio, '--concept', join(folder, 'concept.json'), '--mandate', join(folder, 'mandate.json'), '--trials', '4', '--no-images', '--out', join(folder, out), ...more];
async function begun(child: ChildProcess): Promise<string> {
  let text = '';
  child.stdout!.on('data', (chunk) => { text += chunk; });
  for (let tries = 0; tries < 600 && !/att_\d+/.test(text) && child.exitCode === null; tries++) await soon(50);
  return text;
}

test('lo studio vero: pausa, secondo avvio respinto, trasloco in un’altra cartella, ripresa', async () => {
  const whole = spawnSync(process.execPath, command('intero'), { encoding: 'utf8' });
  assert.equal(whole.status, 0, whole.stderr);

  const child = spawn(process.execPath, command('pausa'), { stdio: ['ignore', 'pipe', 'inherit'] });
  await begun(child);
  const second = spawnSync(process.execPath, command('pausa'), { encoding: 'utf8' });
  assert.equal(second.status, 2);
  assert.match(second.stderr, /già al lavoro/);
  const closed = new Promise<number | null>((done) => child.on('exit', done));
  child.kill('SIGINT');
  const code = await closed;
  // Su Windows il segnale spegne il processo senza avvisarlo: è come staccare la corrente, e deve reggere lo stesso.
  if (process.platform !== 'win32') {
    assert.equal(code, 3, 'in pausa');
    assert.equal(existsSync(join(folder, 'pausa', 'studio.sqlite-wal')), false, 'resta un file solo, che si può copiare');
    mkdirSync(join(folder, 'trasloco'));
    copyFileSync(join(folder, 'pausa', 'studio.sqlite'), join(folder, 'trasloco', 'studio.sqlite'));
  }
  const place = process.platform === 'win32' ? 'pausa' : 'trasloco';
  const resumed = spawnSync(process.execPath, command(place), { encoding: 'utf8' });
  assert.equal(resumed.status, 0, resumed.stderr);
  assert.match(resumed.stdout, /K8_resume/);
  const level = (out: string) => readFileSync(join(folder, out, 'level.json'), 'utf8');
  assert.equal(level(place), level('intero'));
  assert.match(readFileSync(join(folder, place, 'report.md'), 'utf8'), /giocatore simulato, che non sa ancora dove cadono le persone/, 'ADR-032: il voto di difficoltà non è convalidato');
});
