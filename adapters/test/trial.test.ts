import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Crossing } from '../levels/margin.ts';
import { compareTurns, type Turn } from '../levels/trial.ts';

const rows = (margin: number, hit = false): Crossing[] => ['hazard_03', 'hazard_09', 'hazard_10'].map((row, index) => ({ row, margin: margin + index * 0.1, end: hit && index === 0 ? 'spuntoni' : 'tetto' }));
const ORDER = ['Riscaldamento', 'A', 'B', 'B', 'A', 'B', 'A', 'A', 'B'];
const play = (better: number) => ORDER.map((label, index): Turn => ({ turn: index + 1, label, crossings: rows(label === 'B' ? 0.9 + better : 0.9) }));

test('vince chi atterra più lontano dagli spuntoni in tutte le coppie; il riscaldamento non conta', () => {
  const result = compareTurns(ORDER, play(0.5), ['A', 'B']);
  assert.deepEqual(result.differences, [0.5, 0.5, 0.5, 0.5]);
  assert.equal(result.winner, 'B');
  assert.equal(compareTurns(ORDER, play(-0.5), ['A', 'B']).winner, 'A');
  assert.equal(compareTurns(ORDER, play(0), ['A', 'B']).winner, null);
});

test('conta la coppia e non la fila: una partita sola giocata bene non decide', () => {
  const plays = play(0);
  plays[2] = { turn: 3, label: 'B', crossings: rows(1.9) };
  const { winner, odds } = compareTurns(ORDER, plays, ['A', 'B']);
  assert.equal(winner, null);
  assert.ok(odds['B']! < 2);
});

test('si confrontano le stesse file, e ci si ferma alla prima coppia incompleta', () => {
  const plays = play(0.5).filter(({ turn }) => turn !== 5);
  plays[1]!.crossings.pop();
  const { differences, played } = compareTurns(ORDER, plays, ['A', 'B']);
  assert.equal(differences.length, 1, 'la seconda coppia non è finita: quelle dopo aspettano');
  assert.ok(Math.abs(differences[0]! - 0.5) < 1e-9, 'la fila mancante si toglie anche dall’altra partita');
  assert.equal(played, 7);
});

test('di un turno giocato due volte vale il primo', () => {
  const plays = play(0.5);
  assert.deepEqual(compareTurns(ORDER, [...plays, { turn: 2, label: 'A', crossings: rows(2) }], ['A', 'B']).differences, [0.5, 0.5, 0.5, 0.5]);
});
