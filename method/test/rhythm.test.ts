import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { checkPlan, openPlan, reached, type Step } from '../plan.ts';
import { PLENTY, enough, ripe, type Day, type Lesson } from '../rhythm.ts';

const day = (over: Partial<Day> = {}): Day => ({ step: false, stuck: false, surprises: 0, finished: false, asked: false, ...over });
const lesson = (over: Partial<Lesson> = {}): Lesson => ({ minutes: 5, budget: 120, asked: false, empty: false, ...over });

test('si impara a fine fase, quando ci si blocca o quando c’è molto da capire: mai perché è passato del tempo', () => {
  assert.equal(ripe(day()), null);
  assert.equal(ripe(day({ step: true })), 'L1_step');
  assert.equal(ripe(day({ stuck: true })), 'L1_stuck');
  assert.equal(ripe(day({ surprises: PLENTY })), 'L1_full');
  assert.equal(ripe(day({ surprises: PLENTY - 1 })), null);
  assert.equal(ripe(day({ finished: true, step: true })), 'L1_finished');
  assert.equal(ripe(day({ asked: true, finished: true })), 'L1_asked');
});

test('chi lo preferisce impara solo a lavoro finito, o solo quando lo chiede', () => {
  const all = day({ step: true, stuck: true, surprises: 99 });
  assert.equal(ripe(all, 'fine'), null);
  assert.equal(ripe({ ...all, finished: true }, 'fine'), 'L1_finished');
  assert.equal(ripe({ ...all, finished: true }, 'chiesto'), null);
  for (const when of ['fasi', 'fine', 'chiesto'] as const) assert.equal(ripe({ ...all, asked: true }, when), 'L1_asked', 'la richiesta della persona vale sempre');
});

test('si torna a sviluppare quando non si impara più niente di nuovo, o quando il mandato non dà altro tempo', () => {
  assert.equal(enough(lesson()), null);
  assert.equal(enough(lesson({ empty: true })), 'L2_empty');
  assert.equal(enough(lesson({ minutes: 120 })), 'L2_budget');
  assert.equal(enough(lesson({ asked: true, empty: true })), 'L2_asked');
});

const STEPS: Step[] = [
  { name: 'Regge', aim: 'sta in piedi', until: { measure: 'solidità', min: 0.5 }, learn: 'Che cosa cedeva?' },
  { name: 'Convince', aim: 'chi la vede la vuole', until: { measure: 'solidità', min: 0.8 }, learn: 'Che cosa ha fatto cambiare idea?' },
  { name: 'Finita', aim: 'non resta niente da togliere', learn: 'Che cosa rifaremmo?' },
];

test('una fase finisce quando la sua misura è raggiunta, e le fasi si contano in ordine', () => {
  assert.equal(reached(STEPS, {}), 0);
  assert.equal(reached(STEPS, { solidità: 0.6 }), 1);
  assert.equal(reached(STEPS, { solidità: 0.9 }), 2, 'l’ultima, senza misura, la giudica una persona');
  assert.equal(reached([], { solidità: 1 }), 0);
});

test('un piano dice per ogni fase quando finisce e che cosa si vuole imparare', () => {
  assert.deepEqual(checkPlan(STEPS), []);
  assert.match(checkPlan([{ ...STEPS[0]!, learn: 'Studiare i difetti' }, STEPS[2]!]).join(), /Regge: ciò che si vuole imparare va scritto come una domanda/);
  assert.match(checkPlan([STEPS[2]!, STEPS[0]!]).join(), /Finita: solo l’ultima fase può non avere una misura/);
  assert.match(checkPlan([STEPS[1]!, STEPS[0]!]).join(), /Regge: con «solidità» a 0.5 sarebbe già finita/);
  assert.match(checkPlan([STEPS[0]!, { ...STEPS[1]!, name: 'Regge' }]).join(), /due fasi si chiamano «Regge»/);
  assert.match(checkPlan([{ name: 'x' } as Step]).join(), /x: manca «aim»/);
});

test('un progetto senza piano va bene lo stesso; uno con un piano sbagliato si ferma e si spiega', () => {
  const folder = mkdtempSync(join(tmpdir(), 'piano-'));
  assert.deepEqual(openPlan(folder), []);
  writeFileSync(join(folder, 'plan.json'), JSON.stringify({ steps: STEPS }));
  assert.deepEqual(openPlan(folder), STEPS);
  writeFileSync(join(folder, 'plan.json'), JSON.stringify({ steps: [STEPS[2], STEPS[0]] }));
  assert.throws(() => openPlan(folder), /plan\.json.*solo l’ultima fase/s);
});
