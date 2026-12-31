import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HABITS, rested, sleepy, type Day, type Night } from '../rhythm.ts';

const day = (over: Partial<Day> = {}): Day => ({ minutes: 60, surprises: 0, stuck: false, finished: false, asked: false, ...over });
const night = (over: Partial<Night> = {}): Night => ({ minutes: 5, day_minutes: 240, asked: false, empty: false, ...over });

test('chi crea continua a creare, finché non c’è un motivo per dormire', () => {
  assert.equal(sleepy(day()), null);
  assert.equal(sleepy(day({ finished: true })), 'S1_finished');
  assert.equal(sleepy(day({ stuck: true })), 'S1_stuck');
  assert.equal(sleepy(day({ surprises: HABITS.surprises })), 'S1_full');
  assert.equal(sleepy(day({ minutes: HABITS.max_awake })), 'S1_tired');
});

test('appena svegli non ci si riaddormenta, a meno che lo chieda la persona o sia finito il lavoro', () => {
  const fresh = { minutes: HABITS.min_awake - 1, stuck: true, surprises: 99 };
  assert.equal(sleepy(day(fresh)), null, 'altrimenti si passerebbe la giornata ad addormentarsi e svegliarsi');
  assert.equal(sleepy(day({ ...fresh, asked: true })), 'S1_asked');
  assert.equal(sleepy(day({ ...fresh, finished: true })), 'S1_finished');
});

test('si dorme in proporzione a quanto si è creato, almeno un ciclo, e ci si sveglia se non c’è più niente da sognare', () => {
  assert.equal(rested(night()), null);
  assert.equal(rested(night({ minutes: 240 * HABITS.share })), 'S2_rested');
  assert.equal(rested(night({ day_minutes: 10, minutes: HABITS.cycle - 1 })), null, 'anche dopo una giornata breve un ciclo si finisce');
  assert.equal(rested(night({ day_minutes: 10, minutes: HABITS.cycle })), 'S2_rested');
  assert.equal(rested(night({ empty: true })), 'S2_empty');
  assert.equal(rested(night({ asked: true, empty: true })), 'S2_asked');
});
