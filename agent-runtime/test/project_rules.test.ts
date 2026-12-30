/** Le regole di un progetto dentro lo studio: chi le applica, chi le legge, e che cosa succede se cambiano (ADR-035). */
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { evaluateLevel } from '@dreamforge/engine-web';
import { NO_RULES } from '../../method/rules.ts';
import { engineEvaluate } from '../src/kernel/evaluate.ts';
import { Kernel } from '../src/kernel/kernel.ts';
import { replay } from '../src/kernel/replay.ts';
import { levelMeasures, loadProjectRules } from '../src/project_rules.ts';
import { mockArchitect } from '../src/roles/mock.ts';
import { concept, mandate, memoryStore, newRun, options, quickEvaluate, startLevel } from './kernel_helpers.ts';

const folder = mkdtempSync(join(tmpdir(), 'regole-studio-'));
after(() => rmSync(folder, { recursive: true, force: true }));
const rules = (...list: object[]) => { const file = join(folder, 'rules.json'); writeFileSync(file, JSON.stringify({ name: 'Prova', rules: list.map((rule) => ({ because: 'prova', refuted_if: 'mai', state: 'confermata', ...rule })) })); return loadProjectRules(file); };
const wide = { id: 'tolleranza', kind: 'manopola', says: 'Si può perdere un po’ di terreno', knob: { name: 'regression_tolerance', value: 0.4 } };

test('la manopola del progetto vale solo per lui, finisce nel registro e la ripetizione la usa', async () => {
  const run = async (own = NO_RULES) => { const store = memoryStore(); const state = await Kernel.start(options(store, { rules: own }), newRun({ mandate: mandate({ max_tasks: 20 }) })).run(); return { store, state }; };
  const [usual, own] = [await run(), await run(rules(wide))];
  assert.deepEqual([usual.state.settings.tolerance, own.state.settings.tolerance], [0.02, 0.4]);
  const regressions = ({ store }: typeof own) => store.db.prepare("SELECT count(*) n FROM decisions WHERE rule_id = 'Q3_regression'").get()!.n as number;
  assert.ok(regressions(own) < regressions(usual), `${regressions(own)} contro ${regressions(usual)}`);
  for (const { store } of [usual, own]) assert.deepEqual(replay(store, 'run_0001').differences, []);
});

test('ogni ruolo legge le proprie guide', async () => {
  const heard: string[][] = [];
  const own = rules({ id: 'a', kind: 'guida', says: 'Il primo salto è corto', for: ['architect'], state: 'ipotesi' }, { id: 'b', kind: 'guida', says: 'Si vede la meta', for: ['critic'] });
  await Kernel.start(options(memoryStore(), { rules: own, roles: { architect: (request) => { heard.push(request.rules); return mockArchitect(request); } } }), newRun({ mandate: mandate({ max_tasks: 1 }) })).run();
  assert.deepEqual(heard[0], ['Il primo salto è corto (ipotesi)']);
});

test('se le regole cambiano durante una pausa la ripresa se ne accorge, e accettandole usa quelle nuove', async () => {
  const store = memoryStore();
  const pause = new AbortController();
  let done = 0;
  const before = rules(wide);
  await Kernel.start(options(store, { rules: before, setup: { project_rules: before.fingerprint }, pause: pause.signal, onEvents: () => { if (++done === 10) pause.abort(); } }), newRun()).run();
  const now = rules({ ...wide, knob: { name: 'regression_tolerance', value: 0.1 } });
  const changed = options(store, { rules: now, setup: { project_rules: now.fingerprint } });
  assert.throws(() => Kernel.resume(changed, 'run_0001'), /project_rules/);
  const kernel = Kernel.resume(changed, 'run_0001', { accept_changes: true });
  assert.equal(kernel.state.settings.tolerance, 0.1);
  await kernel.run();
  assert.deepEqual(replay(store, 'run_0001').differences, []);
});

test('un vincolo ferma un livello che peggiora, misurato dal motore', () => {
  const level = startLevel();
  const request = { level, base: level, concept, max_entities: 200, defect: null };
  const first = engineEvaluate({ trials: 4 })({ ...request, current: null });
  assert.ok(first.measures!.longest_empty_s! > 0 && first.measures!.duration_s! > 0);
  const strict = engineEvaluate({ trials: 4, rules: rules({ id: 'vuoto', kind: 'vincolo', says: 'Niente tratti vuoti', limit: { measure: 'longest_empty_s', max: 0.5 } }) });
  assert.deepEqual(strict({ ...request, current: null }).blocked_by, [], 'da qualche parte si deve cominciare');
  assert.deepEqual(strict({ ...request, current: first }).blocked_by, [], 'non è peggiorato');
  assert.match(strict({ ...request, current: { ...first, measures: { ...first.measures, longest_empty_s: 1 } } }).blocked_by[0]!, /^vuoto: Niente tratti vuoti/);
});

test('le regole di «Tetti al tramonto» si leggono, e la sua versione migliore le rispetta', async () => {
  const game = (path: string) => fileURLToPath(new URL(`../../examples/tetti-al-tramonto/${path}`, import.meta.url));
  const own = loadProjectRules(game('rules.json'));
  assert.equal(own.knob('regression_tolerance', 0.02), 0.2);
  const versions = (await import(new URL('../../examples/tetti-al-tramonto/levels/versions.json', import.meta.url).href, { with: { type: 'json' } })).default;
  const unmet = (label: string) => { const { level } = versions.find((version: { label: string }) => version.label === label); return own.unmet(levelMeasures(evaluateLevel(level, concept, { trials: 8 }).playtest!)).map((text) => text.split(':')[0]); };
  assert.deepEqual(unmet('Con te'), []);
  assert.deepEqual(unmet('Da sola'), ['niente-tratti-vuoti', 'primo-spigolo-corto'], 'i due difetti indicati da chi ha giocato');
  assert.equal(quickEvaluate({ level: startLevel(), base: startLevel(), concept, max_entities: 200, defect: null, current: null }).blocked_by.length, 0);
});
