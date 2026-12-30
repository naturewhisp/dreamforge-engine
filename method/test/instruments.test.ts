import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { diagnose, type Reading } from '../instruments.ts';
import { raceState, type Start } from '../race_state.ts';

const game = fileURLToPath(new URL('../../examples/tetti-al-tramonto', import.meta.url));

test('sui dati veri: il giocatore simulato è smentito, gli altri restano in prova, le partite si ripetono', () => {
  const readings = diagnose(game, { trials: 12 });
  const by = (id: string): Reading => readings.find((reading) => reading.id === id)!;
  assert.equal(by('simulato-dove').state, 'smentito');
  assert.equal(by('voto-ordine').state, 'in prova');
  assert.equal(by('modello-ordine').state, 'in prova');
  assert.notEqual(by('nostri-perche').state, 'convalidato');
  assert.deepEqual([by('partite-ripetibili').state, by('partite-ripetibili').data], ['convalidato', 1]);
  for (const reading of readings) assert.ok(reading.then.length > 0 && reading.data >= 0, reading.id);
});

const starts = (...differences: number[]): Start[] => differences.map((difference, seed) => ({ race: 'q3_larga', seed, current: 0.8, challenger: 0.8 + difference }));
test('la gara si chiude appena basta, e dopo quindici partenze senza verdetto lascia perdere', () => {
  assert.equal(raceState(starts(0.05, 0.05)).state, 'in corso');
  assert.equal(raceState(starts(0.05, 0.05, 0.05)).state, 'vince la sfidante');
  assert.equal(raceState(starts(-0.05, -0.05, -0.05)).state, 'resta com’è');
  assert.equal(raceState(starts(...Array.from({ length: 15 }, (_, i) => (i % 2 ? 0.01 : -0.01)))).state, 'troppo simili');
  assert.equal(raceState(starts(0.05, 0.05, 0.05, -0.05, -0.05, -0.05, -0.05)).state, 'vince la sfidante', 'dopo il verdetto non si riapre da sola');
});
