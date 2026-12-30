import assert from 'node:assert/strict';
import { test } from 'node:test';
import { improve, judge, type Evaluation } from '../src/ratchet.ts';

const card = (a: number, b: number, blocked_by: string[] = []): Evaluation => ({ aspects: { a, b }, total: (a + b) / 2, blocked_by });
const best = { a: 0.5, b: 0.5 };

test('accetta un miglioramento che non peggiora altro', () => {
  assert.deepEqual(judge(card(0.5, 0.5), card(0.6, 0.5), best), { accepted: true, rule: 'Q1_improved' });
});

test('respinge ciò che è bloccato, anche se il voto è migliore', () => {
  assert.equal(judge(card(0.5, 0.5), card(1, 1, ['impossibile']), best).rule, 'Q2_blocked');
});

test('respinge un guadagno ottenuto sacrificando un altro aspetto', () => {
  assert.equal(judge(card(0.5, 0.5), card(0.9, 0.4), best).rule, 'Q3_regression');
});

test('respinge un guadagno irrilevante', () => {
  assert.equal(judge(card(0.5, 0.5), card(0.501, 0.5), best).rule, 'Q4_no_gain');
});

test('tanti piccoli passi indietro non sommano una perdita', () => {
  // Il confronto è con il massimo mai raggiunto, non solo con l'ultima versione.
  assert.equal(judge(card(0.7, 0.485), card(0.9, 0.47), { a: 0.7, b: 0.5 }).rule, 'Q3_regression');
});

test('improve parte dall’aspetto più debole e non torna mai indietro', () => {
  const focused: string[] = [];
  const totals: number[] = [];
  const result = improve<{ a: number; b: number }>({
    initial: { a: 0.2, b: 0.6 },
    evaluate: ({ a, b }) => card(Math.min(a, 1), Math.min(b, 1)),
    propose: (value, { focus, iteration }) => {
      focused.push(focus);
      return iteration % 3 === 0 ? { ...value, [focus]: 0 } : { ...value, [focus]: value[focus as 'a' | 'b'] + 0.1 };
    },
    maxIterations: 40, patience: 10,
    onStep: ({ champion }) => totals.push(champion.total),
  });
  assert.equal(focused[0], 'a');
  assert.ok(totals.every((total, index) => index === 0 || total >= totals[index - 1]!));
  assert.ok(result.evaluation.total > 0.99);
  assert.equal(result.versions.length, result.history.filter(({ accepted }) => accepted).length + 1);
});

test('si ferma quando non migliora più', () => {
  const result = improve<number>({ initial: 1, evaluate: () => card(0.5, 0.5), propose: (value) => value, maxIterations: 1000, patience: 7 });
  assert.deepEqual([result.history.length, result.stopped], [7, 'plateau']);
});

test('una partenza bloccata si sostituisce alla prima versione che rispetta i requisiti', () => {
  const result = improve<number>({ initial: 0, evaluate: (value) => card(0.1, 0.1, value > 2 ? [] : ['impossibile']), propose: (_, { iteration }) => iteration, maxIterations: 10, patience: 10 });
  assert.deepEqual([result.champion, result.evaluation.blocked_by], [3, []]);
});

test('quanto terreno si può perdere è una manopola, e si può provare senza cambiare la regola', () => {
  const [champion, candidate] = [
    { blocked_by: [], aspects: { a: 0.9, b: 0.5 }, total: 0.7 },
    { blocked_by: [], aspects: { a: 0.84, b: 0.8 }, total: 0.82 },
  ];
  assert.equal(judge(champion, candidate, champion.aspects, { tolerance: 0.02 }).rule, 'Q3_regression');
  assert.equal(judge(champion, candidate, champion.aspects, { tolerance: 0.1 }).rule, 'Q1_improved');
  const result = improve({ initial: 0, evaluate: (value) => (value === 0 ? champion : candidate), propose: () => 1, maxIterations: 1, patience: 5, tolerance: 0.1 });
  assert.equal(result.champion, 1);
});
