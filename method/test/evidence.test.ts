import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Comparison, orderBet, placesBet, probabilityBet, rateBet, state, Watch } from '../evidence.ts';

/** Media di una scommessa su tutti gli esiti, quando ha ragione la risposta banale: non deve mai superare 1. */
const permutations = <T>(items: T[]): T[][] => (items.length <= 1 ? [items] : items.flatMap((item, i) => permutations([...items.slice(0, i), ...items.slice(i + 1)]).map((rest) => [item, ...rest])));
const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;

test('dove si cade: se si cade a caso la scommessa non guadagna, se il simulato ha ragione sì', () => {
  const claim = [0.01, 0.05, 0.3, 0.6, 0];
  const pairs = claim.flatMap((_, a) => claim.flatMap((__, b) => (a === b ? [] : [[a, b]])));
  assert.ok(Math.abs(mean(pairs.map((places) => placesBet(claim, places))) - 1) < 1e-9);
  assert.ok(placesBet(claim, [3]) > 1.5);
  assert.ok(placesBet(claim, [0]) < 1);
  assert.ok(placesBet(claim, [4]) >= 0.1 - 1e-9, 'una caduta sola, in un posto creduto impossibile, non decide');
  assert.equal(placesBet(claim, []), 1);
});

test('ordinare come le persone: a caso non si guadagna, dodici livelli giusti bastano', () => {
  const votes = [1, 2, 3, 4];
  assert.ok(Math.abs(mean(permutations(votes).map((guess) => orderBet(guess, votes))) - 1) < 1e-9);
  assert.ok(Math.abs(mean(permutations([1, 2, 3]).map((guess) => orderBet(guess, [4, 4, 5]))) - 1) < 1e-9, 'anche con voti pari');
  const twelve = Array.from({ length: 12 }, (_, i) => i);
  assert.ok(orderBet(twelve, twelve) > 20);
  assert.ok(orderBet(twelve, [...twelve].reverse()) < 0.05);
  assert.equal(orderBet([3, 3], [1, 2]), 1, 'chi non si sbilancia non guadagna e non perde');
});

test('una quota di successi: contro la soglia, nei due versi', () => {
  // Se il vero è proprio la soglia, in media non si guadagna.
  for (const bet of ['sopra', 'sotto'] as const) assert.ok(Math.abs(0.75 * rateBet(true, 0.75, bet) + 0.25 * rateBet(false, 0.75, bet) - 1) < 1e-9);
  assert.ok(rateBet(false, 0.75, 'sotto') > 1 && rateBet(true, 0.75, 'sopra') > 1);
});

test('confronto: se vantaggi e svantaggi sono simmetrici non si guadagna, qualunque sia l’unità', () => {
  // Tutte le sequenze di segni sulle stesse grandezze: è ciò che succede se nessuno dei due è migliore.
  const sizes = [3, 1, 4, 1.5, 9];
  const run = (signs: number[], unit: number) => { const comparison = new Comparison(); return sizes.reduce((capital, size, i) => capital * comparison.add(size * signs[i]! * unit).bet, 1); };
  const signs = Array.from({ length: 32 }, (_, bits) => sizes.map((__, i) => ((bits >> i) & 1 ? 1 : -1)));
  for (const unit of [1, 1e-6, 1e6]) assert.ok(Math.abs(mean(signs.map((each) => run(each, unit))) - 1) < 1e-9);
  assert.ok(run([1, 1, 1, 1, 1], 1) > 5);
  assert.equal(new Comparison().add(0).bet, 1);
});

test('una probabilità detta prima: se vale quella solita non si guadagna', () => {
  assert.ok(Math.abs(0.3 * probabilityBet(0.9, 0.3, true) + 0.7 * probabilityBet(0.9, 0.3, false) - 1) < 1e-9);
  assert.ok(probabilityBet(1, 0.5, false) > 0, 'chi è sicurissimo e sbaglia non perde tutto');
});

test('gli stati: in prova, convalidato, smentito; e chi peggiora si vede anche dopo una lunga storia buona', () => {
  assert.equal(state(1), 'in prova');
  assert.equal(state(20), 'convalidato');
  assert.equal(state(1 / 20), 'smentito');
  const watch = new Watch();
  for (let i = 0; i < 30; i++) watch.add(1.5, 1 / 1.5);
  assert.equal(watch.state, 'convalidato');
  let plays = 0;
  while (watch.state === 'convalidato' && plays < 100) { watch.add(0.5, 2); plays++; }
  assert.equal(watch.state, 'peggiorato');
  assert.ok(plays <= 6, `${plays}`);
  assert.equal(new Watch().state, 'in prova');
});

test('chi è smentito non si riscatta aspettando: serve una versione nuova, e ogni versione deve convincere di più', () => {
  const watch = new Watch();
  for (let i = 0; i < 5; i++) watch.add(0.5, 2);
  assert.equal(watch.state, 'smentito');
  for (let i = 0; i < 20; i++) watch.add(2, 0.5);
  assert.equal(watch.state, 'smentito', 'una serie fortunata non basta');
  const steps = (version: number) => { const next = new Watch(version); let count = 0; while (next.state === 'in prova') { next.add(2, 0.5); count++; } return count; };
  assert.deepEqual([steps(1), steps(2), steps(4)], [5, 7, 9]);
});
