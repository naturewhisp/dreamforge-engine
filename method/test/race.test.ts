/** Una gara su un mestiere qualunque: il comando è un programmino che scrive un numero. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { Lease } from '../lease.ts';
import { startsOf } from '../race.ts';
import { raceState, type Start } from '../race_state.ts';

const folder = mkdtempSync(join(tmpdir(), 'gara-'));
after(() => rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }));
const script = (body: string) => writeFileSync(join(folder, 'cuoci.mjs'), `const [, seed, , options] = process.argv.slice(2); const { gradi } = JSON.parse(options); ${body}`);
const races = (better?: string) => writeFileSync(join(folder, 'method.json'), JSON.stringify({ project: 'Il forno', instruments: [], races: [{ id: 'gradi', name: 'Dieci gradi in più', run: ['node', join(folder, 'cuoci.mjs')], current: { gradi: 200 }, challenger: { gradi: 210 }, ...(better ? { better } : {}) }] }));
const race = (...more: string[]) => spawnSync(process.execPath, ['--disable-warning=ExperimentalWarning', fileURLToPath(new URL('../race.ts', import.meta.url)), folder, '--jobs', '1', ...more], { encoding: 'utf8' });

const starts = (...differences: number[]): Start[] => differences.map((difference, seed) => ({ race: 'x', seed, current: 80, challenger: 80 + difference }));
test('la gara si chiude appena basta, e dopo quindici partenze senza verdetto lascia perdere', () => {
  assert.equal(raceState(starts(5, 5)).state, 'in corso');
  assert.equal(raceState(starts(5, 5, 5, 5)).state, 'vince la sfidante');
  assert.equal(raceState(starts(5, 5, 5, 5), 'più basso').state, 'resta com’è');
  assert.equal(raceState(starts(...Array.from({ length: 15 }, (_, i) => (i % 2 ? 1 : -1)))).state, 'troppo simili');
  assert.equal(raceState(starts(5, 5, 5, 5, -5, -5, -5, -5, -5)).state, 'vince la sfidante', 'dopo il verdetto non si riapre da sola');
});

test('fa partire il comando del progetto, salta le partenze riservate, si ferma al verdetto e riprende', () => {
  races('più basso');
  script("if (seed === '2') process.exit(4); console.log('cuocio…'); console.log(60 - gradi / 10 + Number(seed));");
  const first = race('--starts', '2');
  assert.equal(first.status, 0, first.stderr);
  assert.deepEqual(startsOf(folder, 'gradi').map(({ seed }) => seed), [1, 3]);
  const second = race('--starts', '20');
  assert.match(second.stdout, /vince la sfidante dopo \d partenze/);
  assert.ok(startsOf(folder, 'gradi').length < 8, 'non continua dopo il verdetto');
});

test('un comando che non dà un numero è un errore spiegato, e la gara ha un solo padrone', () => {
  rmSync(join(folder, 'races.jsonl'));
  script("console.log('bruciato');");
  const { status, stderr } = race();
  assert.notEqual(status, 0);
  assert.match(stderr, /la partenza 1 non ha dato un numero .*bruciato/);
  const lease = Lease.take(folder)!;
  assert.equal(race().status, 2);
  lease.release();
  assert.throws(() => readFileSync(join(folder, 'races.jsonl')), /ENOENT/);
});
