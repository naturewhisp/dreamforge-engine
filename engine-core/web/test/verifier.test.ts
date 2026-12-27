import assert from 'node:assert/strict';
import { test } from 'node:test';
import { stateHash } from '../src/canonical.ts';
import { rotateWorld } from '../src/rotation.ts';
import { validateContract } from '../src/schema.ts';
import type { CheckResult, Entity, Scene, VerificationReport } from '../src/types.ts';
import { verify, type VerifyOptions } from '../src/verifier.ts';
import { box, entity, floatingChair, room } from './helpers.ts';

const run = (scene: Scene, options: Partial<VerifyOptions> = {}): VerificationReport => {
  const report = verify(scene, { reportId: 'ver_0001', ...options });
  assert.deepEqual(validateContract('verification_report', report), [], 'il rapporto deve rispettare il proprio schema');
  return report;
};
const failures = (report: VerificationReport) =>
  report.checks.filter(({ status }) => status === 'fail').map((c) => `${c.check}.${c.quantity}:${c.entity_ids.join('+')}:${c.origin}`).sort();
const pick = (report: VerificationReport, check: string, id: string): CheckResult => {
  const found = report.checks.find((c) => c.check === check && c.entity_ids[0] === id);
  assert.ok(found, `controllo assente: ${check} ${id}`);
  return found;
};
const edit = (scene: Scene, change: (copy: Scene) => void): Scene => {
  const copy = structuredClone(scene);
  change(copy);
  return copy;
};
const lift = (id: string, by: number) => (scene: Scene) => { entity(scene, id).transform.position[1] += by; };

const seated = edit(floatingChair(), (scene) => { entity(scene, 'chair_01').transform.position[1] = 0.45; });
const ceiling: Entity = {
  ...box('ceiling_01', [6, 1, 6], [0, 0, 0]), semantic_class: 'ceiling', mesh: { primitive: 'plane' }, body: 'static', support: { type: 'none' },
  transform: { position: [0, 3, 0], rotation: [1, 0, 0, 0], scale: [6, 1, 6] },
};

test('la sedia sospesa fallisce con la misura e la correzione della documentazione', () => {
  const report = run(floatingChair());
  assert.equal(report.result, 'fail');
  assert.equal(report.state_hash, stateHash(floatingChair()));
  assert.deepEqual(failures(report), ['support.gap:chair_01+floor_01:new']);
  const check = pick(report, 'support', 'chair_01');
  assert.equal(check.measured, 0.35);
  assert.deepEqual(check.suggested_operation, { op: 'translate', entity_id: 'chair_01', axis: 'y', value: -0.35 });
});

test('la sedia a terra passa', () => {
  const report = run(seated);
  assert.equal(report.result, 'pass', JSON.stringify(failures(report)));
});

test('uno scarto sotto la tolleranza passa, uno sopra no', () => {
  assert.equal(run(edit(seated, lift('chair_01', 0.004))).result, 'pass');
  assert.equal(run(edit(seated, lift('chair_01', 0.006))).result, 'fail');
  assert.equal(run(edit(seated, lift('chair_01', -0.004))).result, 'pass');
  assert.equal(run(edit(seated, lift('chair_01', -0.006))).result, 'fail');
});

test('dichiarare “nessun appoggio” non salva una sedia sospesa', () => {
  const report = run(edit(floatingChair(), (scene) => { entity(scene, 'chair_01').support = { type: 'none' }; }));
  assert.deepEqual(failures(report), ['class.support_type:chair_01:new']);
});

test('un lampadario fissato al soffitto è corretto, staccato no', () => {
  const lamp = (y: number) => box('lamp_01', [0.4, 0.5, 0.4], [0, y, 0], { semantic_class: 'ceiling_lamp', support: { type: 'attached', target_id: 'ceiling_01' } });
  assert.equal(run(room(ceiling, lamp(2.5))).result, 'pass');
  const detached = run(room(ceiling, lamp(2.3)));
  assert.deepEqual(failures(detached), ['support.gap:lamp_01+ceiling_01:new']);
  assert.deepEqual(pick(detached, 'support', 'lamp_01').suggested_operation, { op: 'translate', entity_id: 'lamp_01', axis: 'y', value: 0.2 });
});

test('una classe sconosciuta dà un esito incerto, mai positivo', () => {
  const report = run(edit(seated, (scene) => { entity(scene, 'chair_01').semantic_class = 'throne'; }));
  assert.equal(report.result, 'pass_with_unknowns');
  assert.equal(pick(report, 'class', 'chair_01').status, 'not_applicable');
});

test('due oggetti compenetrati falliscono con la profondità', () => {
  const report = run(room(box('crate_a', [1, 1, 1], [0, 0, 0]), box('crate_b', [1, 1, 1], [0.9, 0, 0])));
  assert.deepEqual(failures(report), ['penetration.depth:crate_a+crate_b:new']);
  assert.equal(pick(report, 'penetration', 'crate_a').measured, 0.1);
});

test('oggetti accostati non sono compenetrati, e quelli lontani non compaiono', () => {
  const report = run(room(box('crate_a', [1, 1, 1], [0, 0, 0]), box('crate_b', [1, 1, 1], [1, 0, 0]), box('crate_c', [1, 1, 1], [-2, 0, 2])));
  assert.equal(report.result, 'pass');
  const pairs = report.checks.filter(({ check }) => check === 'penetration').map(({ entity_ids }) => entity_ids.join('+'));
  assert.ok(pairs.includes('crate_a+crate_b') && !pairs.includes('crate_a+crate_c'), pairs.join());
});

test('toccare un tavolo di lato non è un appoggio', () => {
  const table = box('table_01', [1, 0.75, 1], [0, 0, 0], { semantic_class: 'table' });
  const beside = box('crate_01', [0.4, 0.4, 0.4], [0.7, 0.3, 0], { support: { type: 'surface', target_id: 'table_01' } });
  const report = run(room(table, beside));
  assert.deepEqual(failures(report), ['support.gap:crate_01+table_01:new']);
  assert.equal(pick(report, 'support', 'crate_01').suggested_operation, undefined);
});

test('un oggetto che non sta sopra il suo appoggio ha misura nulla', () => {
  const table = box('table_01', [1, 0.75, 1], [0, 0, 0], { semantic_class: 'table' });
  const far = box('crate_01', [0.4, 0.4, 0.4], [2, 0.75, 0], { support: { type: 'surface', target_id: 'table_01' } });
  assert.equal(pick(run(room(table, far)), 'support', 'crate_01').measured, null);
});

test('una sedia alta tre metri fallisce per la scala, anche se coricata', () => {
  const tall = box('chair_01', [0.45, 3, 0.45], [0, 0, 0], { semantic_class: 'chair' });
  assert.deepEqual(failures(run(room(tall))), ['scale.height:chair_01:new']);
  const lying = structuredClone(tall);
  lying.transform.rotation = rotateWorld([0, 0, 0, 1], 'z', 90);
  lying.transform.position = [0, 0.225, 0];
  assert.deepEqual(failures(run(room(lying))), ['scale.height:chair_01:new']);
});

test('uscire dai limiti della scena è un errore', () => {
  const report = run(room(box('crate_01', [1, 1, 1], [4.8, 0, 0])), {});
  assert.ok(failures(report).includes('bounds.overshoot:crate_01:new'), failures(report).join());
  assert.equal(pick(report, 'bounds', 'crate_01').measured, 0.3);
});

test('il numero massimo di entità del mandato è verificato', () => {
  assert.equal(run(seated, { maxEntities: 2 }).result, 'pass');
  assert.deepEqual(failures(run(seated, { maxEntities: 1 })), ['bounds.entity_count::new']);
});

test('una scena non valida dà un rapporto, non un’eccezione', () => {
  const report = run({ ...floatingChair(), entities: 'nessuna' } as unknown as Scene);
  assert.deepEqual([report.result, report.state_hash, report.checks.length], ['fail', null, 1]);
  assert.match(report.checks[0]!.detail!, /entities/);
});

test('il rapporto non dipende dall’ordine delle entità', () => {
  const scene = room(box('crate_a', [1, 1, 1], [0, 0, 0]), box('crate_b', [1, 1, 1], [0.9, 0, 0]), box('crate_c', [1, 1, 1], [0, 1.2, 0]));
  const reversed = edit(scene, (copy) => { copy.entities.reverse(); });
  assert.deepEqual(run(reversed), run(scene));
});

test('un oggetto finito dietro una parete è rilevato, qualunque appoggio dichiari', () => {
  const wall: Entity = { ...ceiling, id: 'wall_01', semantic_class: 'wall', transform: { position: [-3, 1.5, 0], rotation: rotateWorld([0, 0, 0, 1], 'z', -90), scale: [3, 1, 6] } };
  const report = run(room(wall, box('crate_01', [0.3, 0.3, 0.3], [-3.3, 0, 0])));
  assert.ok(failures(report).some((failure) => failure.startsWith('penetration.depth:crate_01+wall_01')), failures(report).join());
});

test('una parete interna che incrocia pavimento e soffitto non è una compenetrazione', () => {
  const wall: Entity = { ...ceiling, id: 'wall_01', semantic_class: 'wall', transform: { position: [-2, 1.5, 0], rotation: rotateWorld([0, 0, 0, 1], 'z', -90), scale: [3.4, 1, 6] } };
  assert.equal(run(room(ceiling, wall)).result, 'pass');
});

// Origine dei difetti (contratti, §5.1).
const twoDefects = room(
  box('crate_a', [0.5, 0.5, 0.5], [-1, 0.2, 0]),
  box('crate_b', [0.5, 0.5, 0.5], [1, 0.3, 0]),
);
const target = (id: string) => [{ check: 'support' as const, entity_id: id }];

test('due errori si correggono uno alla volta', () => {
  const fixedA = edit(twoDefects, lift('crate_a', -0.2));
  const first = run(fixedA, { base: twoDefects, targets: target('crate_a') });
  assert.equal(first.result, 'pass');
  assert.equal(first.base_state_hash, stateHash(twoDefects));
  assert.deepEqual(failures(first), ['support.gap:crate_b+floor_01:inherited']);
  const fixedB = edit(fixedA, lift('crate_b', -0.3));
  assert.deepEqual(failures(run(fixedB, { base: fixedA, targets: target('crate_b') })), []);
});

test('non risolvere il difetto assegnato è un errore', () => {
  const report = run(edit(twoDefects, lift('crate_a', -0.1)), { base: twoDefects, targets: target('crate_a') });
  assert.equal(report.result, 'fail');
  assert.ok(failures(report).includes('support.gap:crate_a+floor_01:targeted'));
});

test('peggiorare un difetto ereditato è un errore', () => {
  const worse = edit(twoDefects, (scene) => { lift('crate_a', -0.2)(scene); lift('crate_b', 0.1)(scene); });
  const report = run(worse, { base: twoDefects, targets: target('crate_a') });
  assert.equal(report.result, 'fail');
  assert.deepEqual(failures(report), ['support.gap:crate_b+floor_01:worsened']);
});

test('introdurre un difetto nuovo è un errore', () => {
  const broken = edit(twoDefects, (scene) => {
    lift('crate_a', -0.2)(scene);
    scene.entities.push(box('crate_c', [0.5, 0.5, 0.5], [0, 0.4, 1]));
  });
  const report = run(broken, { base: twoDefects, targets: target('crate_a') });
  assert.ok(failures(report).includes('support.gap:crate_c+floor_01:new'));
  assert.equal(report.result, 'fail');
});

test('cancellare l’oggetto non risolve il difetto, se il compito non lo ammette', () => {
  const removed = edit(twoDefects, (scene) => { scene.entities = scene.entities.filter(({ id }) => id !== 'crate_a'); });
  const report = run(removed, { base: twoDefects, targets: target('crate_a') });
  assert.equal(report.result, 'fail');
  assert.equal(pick(report, 'support', 'crate_a').origin, 'targeted');
  assert.equal(run(removed, { base: twoDefects, targets: [{ check: 'support', entity_id: 'crate_a', removal_allowed: true }] }).result, 'pass');
});

test('cambiare appoggio dichiarato non fa sparire il difetto assegnato', () => {
  const table = box('table_01', [1, 0.75, 1], [-1, 0, 2], { semantic_class: 'table' });
  const base = edit(twoDefects, (scene) => { scene.entities.push(table); });
  const evaded = edit(base, (scene) => { entity(scene, 'crate_a').support = { type: 'surface', target_id: 'table_01' }; });
  assert.ok(failures(run(evaded, { base, targets: target('crate_a') })).includes('support.gap:crate_a+table_01:targeted'));
});

test('un’incognita già presente nella base non rende incerto un compito che non la tocca', () => {
  const base = edit(twoDefects, (scene) => { scene.entities.push(box('totem_01', [0.4, 1, 0.4], [0, 0, -2], { semantic_class: 'totem' })); });
  assert.equal(run(edit(base, lift('crate_a', -0.2)), { base, targets: target('crate_a') }).result, 'pass');
  const touched = edit(base, (scene) => { lift('crate_a', -0.2)(scene); entity(scene, 'totem_01').transform.position[0] = 0.5; });
  assert.equal(run(touched, { base, targets: target('crate_a') }).result, 'pass_with_unknowns');
});
