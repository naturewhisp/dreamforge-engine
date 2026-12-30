import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { stateHash, validateContract, type Snapshot } from '@dreamforge/engine-web';
import { SnapshotRenderer } from '@dreamforge/engine-web/render';
import { Kernel } from '../src/kernel/kernel.ts';
import { replay } from '../src/kernel/replay.ts';
import type { Store } from '../src/kernel/store.ts';
import { photographer, type Photographer } from '../src/photographer.ts';
import { mockCritic, openedImages } from '../src/roles/mock.ts';
import type { Critic, CriticRequest } from '../src/roles/types.ts';
import { mandate, memoryStore, newRun, options, quickEvaluate } from './kernel_helpers.ts';

const folder = mkdtempSync(join(tmpdir(), 'photos-'));
after(() => rmSync(folder, { recursive: true, force: true }));

const fake = (id: string): Snapshot => ({
  schema_version: '0.1', snapshot_id: id, state_hash: `sha256:${'0'.repeat(64)}`, renderer: { name: 'finto', version: '0.1.0', backend: 'nessuno', adapter: 'nessuno' },
  views: [{ camera_id: 'cam_main', camera: { id: 'cam_main', position: [1, 1, 1], target: [0, 0, 0], fov_y_deg: 50, near: 0.1, far: 10 }, files: { rgb: 'a.png', depth: 'b.png', entity_id: 'c.png' }, entity_colors: { goal_01: 1 } }],
});
const pictures: Photographer = { take: async ({ attempt_id }) => fake(`snap_${attempt_id}`), folder: (run_id, attempt_id) => join(folder, run_id, attempt_id), sizeMb: () => 0 };
const broken: Photographer = { ...pictures, take: async () => { throw new Error('browser caduto'); } };
const run = () => newRun({ mandate: mandate({ max_tasks: 6 }) });
const types = (store: Store) => store.events('run_0001').map(({ event }) => event.type);

test('si fotografa solo ciò che il Critic deve vedere, e lui riceve immagini e criteri, non la geometria', async () => {
  const seen: CriticRequest[] = [];
  const critic: Critic = (request, signal) => { seen.push(request); return mockCritic()(request, signal); };
  const store = memoryStore();
  await Kernel.start({ ...options(store, { roles: { critic } }), photographer: pictures }, run()).run();
  assert.ok(seen.length > 0);
  assert.equal(types(store).filter((type) => type === 'snapshot_taken').length, seen.length);
  assert.deepEqual(Object.keys(seen[0]!).sort(), ['attempt_id', 'concept', 'directory', 'goal', 'rules', 'snapshot']);
  assert.equal(seen[0]!.snapshot!.snapshot_id, `snap_${seen[0]!.attempt_id}`);
  assert.deepEqual(replay(store, 'run_0001', quickEvaluate).differences, []);
});

test('se le immagini mancano il Critic non viene interpellato e si accetta con riserva', async () => {
  const store = memoryStore();
  let asked = 0;
  const critic: Critic = (request, signal) => { asked++; return mockCritic()(request, signal); };
  await Kernel.start({ ...options(store, { roles: { critic } }), photographer: broken }, run()).run();
  assert.equal(asked, 0);
  const reasons = store.db.prepare("SELECT rationale FROM decisions WHERE rule_id = 'R6_reservations'").all().map(({ rationale }) => String(rationale));
  assert.ok(reasons.length > 0);
  for (const reason of reasons) assert.match(reason, /immagini/);
  assert.deepEqual(replay(store, 'run_0001', quickEvaluate).differences, []);
});

test('un giudizio su immagini di un altro tentativo non vale', async () => {
  const store = memoryStore();
  const critic: Critic = async (request, signal) => ({ ...(await mockCritic()(request, signal)), snapshot_id: 'snap_other' });
  await Kernel.start({ ...options(store, { roles: { critic } }), photographer: pictures }, run()).run();
  assert.equal(store.db.prepare("SELECT count(*) n FROM decisions WHERE rule_id = 'R4_accept'").get()!.n, 0);
});

test('alla ripresa non si rifanno le fotografie già salvate', async () => {
  let taken = 0;
  const counting: Photographer = { ...pictures, take: (request) => { taken++; return pictures.take(request); } };
  const store = memoryStore();
  let stop = false;
  const critic: Critic = (request, signal) => { if (!stop) { stop = true; throw new Error('interruzione'); } return mockCritic()(request, signal); };
  const kernel = Kernel.start({ ...options(store, { roles: { critic } }), photographer: counting }, run());
  while (!kernel.state.attempt?.snapshot) await kernel.step();
  assert.equal(taken, 1);
  const { attempt_id } = kernel.state.attempt;
  const resumed = Kernel.resume({ ...options(store), photographer: counting }, 'run_0001');
  await resumed.step();
  assert.equal(taken, 1);
  assert.ok(resumed.state.attempt === null || resumed.state.attempt.attempt_id === attempt_id);
});

test('il disco occupato dalle immagini conta nel budget', async () => {
  const store = memoryStore();
  const state = await Kernel.start({ ...options(store), photographer: { ...pictures, sizeMb: () => 5000 } }, run()).run();
  assert.equal(state.ended, 'budget');
  assert.match(String(store.db.prepare('SELECT rationale FROM decisions ORDER BY seq DESC LIMIT 1').get()!.rationale), /disco/);
});

test('con il renderer vero le immagini arrivano al Critic, leggibili e del livello giusto', async () => {
  const renderer = new SnapshotRenderer();
  const store = memoryStore();
  const checked: number[] = [];
  const critic: Critic = (request, signal) => {
    checked.push(openedImages(request));
    assert.deepEqual(validateContract('snapshot', request.snapshot), []);
    return mockCritic()(request, signal);
  };
  try {
    const state = await Kernel.start({ ...options(store, { roles: { critic }, limits: { timeout_ms: 60_000, retries: 0 } }), photographer: photographer(renderer, folder) }, newRun({ mandate: mandate({ max_tasks: 2 }) })).run();
    assert.ok(checked.length > 0 && checked.every((images) => images >= 9), String(checked));
    const shown = new Map(store.events('run_0001').flatMap(({ event }) => (event.type === 'snapshot_taken' ? [[event.attempt_id, event.snapshot!.state_hash] as const] : [])));
    const accepted = store.events('run_0001').flatMap(({ event }) => (event.type === 'level_updated' ? [event] : []));
    assert.ok(accepted.length > 0 && state.versions.length > 1);
    for (const attempt_id of shown.keys()) assert.equal(JSON.parse(readFileSync(join(folder, 'run_0001', attempt_id, 'snapshot.json'), 'utf8')).snapshot_id, `snap_${attempt_id}`, 'ogni tentativo conserva le proprie immagini');
    for (const { attempt_id, level_hash } of accepted) assert.equal(shown.get(attempt_id), stateHash(store.level(level_hash).scene), 'le immagini sono della versione accettata');
  } finally {
    await renderer.close();
  }
});
