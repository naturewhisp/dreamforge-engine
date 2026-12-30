/** Una gara su un mestiere qualunque: il comando è un programmino che scrive un numero. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { Lease } from '../lease.ts';
import { outcomesOf } from '../race.ts';
import { raceState, type Outcome, type Start } from '../race_state.ts';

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

test('il verdetto non dipende da chi finisce prima: contano i semi, in fila e senza buchi', () => {
  const all = starts(-5, 1, 5, 5, 5, 5, 5, 5);
  assert.deepEqual(raceState([...all].reverse()), raceState(all));
  const hole = all.filter(({ seed }) => seed !== 2);
  assert.deepEqual(raceState(hole), { ...raceState(all.slice(0, 2)), missing: 2 }, 'dopo un buco non si conta più: potrebbe mancare proprio la partenza scomoda');
  assert.equal(raceState(all.slice(1), 'più alto', 0).starts, 0, 'manca la prima');
  const reserved: Outcome[] = [...hole, { race: 'x', seed: 2, reserved: true }];
  assert.equal(raceState(reserved).state, 'vince la sfidante', 'una partenza riservata non è un buco');
});

test('fa partire il comando del progetto, salta le partenze riservate, si ferma al verdetto e riprende', () => {
  races('più basso');
  script("if (seed === '2') process.exit(4); console.log('cuocio…'); console.log(60 - gradi / 10 + Number(seed));");
  const first = race('--starts', '2');
  assert.equal(first.status, 0, first.stderr);
  assert.deepEqual(outcomesOf(folder, 'gradi').map((outcome) => ['reserved' in outcome, outcome.seed]), [[false, 1], [true, 2], [false, 3]]);
  const second = race('--starts', '20');
  assert.match(second.stdout, /vince la sfidante dopo \d partenze/);
  assert.ok(outcomesOf(folder, 'gradi').length < 8, 'non continua dopo il verdetto');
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

/** Il giro di una gara su tante macchine: un piano, una partenza per macchina, una raccolta. */
test('una gara si può dividere su tante macchine, e raccolta in qualunque ordine dà lo stesso registro', () => {
  races('più basso');
  script("if (seed === '2') process.exit(4); console.log(60 - gradi / 10 + Number(seed));");
  rmSync(join(folder, 'races.jsonl'), { force: true });
  const plan = JSON.parse(race('--plan', '--starts', '6').stdout);
  assert.deepEqual(plan, { project: folder, race: 'gradi', seeds: [1, 2, 3, 4, 5, 6] });
  assert.equal(JSON.parse(race('--plan', '--starts', '40').stdout).seeds.length, 15, 'oltre la quindicesima non servirebbero');

  const into = join(folder, 'arrivi');
  for (const seed of [5, 2, 6, 1, 3]) assert.equal(race('--only', String(seed), '--into', into).status, 0);
  assert.deepEqual(readdirSync(into).sort(), ['gradi-1.json', 'gradi-2.json', 'gradi-3.json', 'gradi-5.json', 'gradi-6.json']);
  assert.deepEqual(outcomesOf(folder, 'gradi'), [], 'chi fa una partenza non tocca il registro');

  const first = race('--collect', into);
  assert.equal(first.status, 0, first.stderr);
  assert.deepEqual(outcomesOf(folder, 'gradi').map(({ seed }) => seed), [1, 2, 3, 5, 6]);
  assert.match(first.stdout, /in corso dopo 2 partenze.*\n.*manca la 4/);
  assert.deepEqual(JSON.parse(race('--plan', '--starts', '2').stdout).seeds, [4, 7], 'il giro dopo riempie il buco');

  assert.match(first.stdout, /partenza 1: 41 contro 40\n/, 'chi legge vede ogni partenza');

  const oneFile = join(folder, 'nota.jsonl');
  writeFileSync(oneFile, readdirSync(into).map((file) => readFileSync(join(into, file), 'utf8')).join(''));
  assert.match(race('--collect', oneFile).stdout, /5 partenze già note, tutte uguali/, 'vale anche un file solo, una partenza per riga');

  const again = race('--collect', into);
  assert.match(again.stdout, /5 partenze già note, tutte uguali/);
  assert.equal(outcomesOf(folder, 'gradi').length, 5, 'raccogliere due volte non raddoppia');
  assert.deepEqual(JSON.parse(race('--plan', '--again').stdout).seeds, [1, 3, 5, 6], 'si possono rifare quelle note, per controllare una macchina nuova');
});

test('senza cartella cerca la gara tra i progetti elencati: chi preme il pulsante dice solo il nome', () => {
  const list = mkdtempSync(join(tmpdir(), 'elenco-'));
  after(() => rmSync(list, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }));
  writeFileSync(join(list, 'method.projects.json'), JSON.stringify([folder]));
  const from = (...more: string[]) => spawnSync(process.execPath, ['--disable-warning=ExperimentalWarning', fileURLToPath(new URL('../race.ts', import.meta.url)), '--plan', ...more], { encoding: 'utf8', cwd: list });
  assert.equal(JSON.parse(from('--race', 'gradi').stdout).project, folder);
  assert.equal(JSON.parse(from().stdout).race, 'gradi', 'senza nome, la prima aperta');
  assert.match(from('--race', 'sale').stderr, /gara sconosciuta: sale/);
});

test('una partenza rifatta con un numero diverso ferma la raccolta, e un file estraneo pure', () => {
  const into = join(folder, 'altra-macchina');
  mkdirSync(into);
  const before = readFileSync(join(folder, 'races.jsonl'), 'utf8');
  writeFileSync(join(into, 'gradi-1.json'), JSON.stringify({ race: 'gradi', seed: 1, current: 41, challenger: 40.5 }));
  writeFileSync(join(into, 'gradi-9.json'), JSON.stringify({ race: 'gradi', seed: 9, current: 49, challenger: 48 }));
  const changed = race('--collect', into);
  assert.equal(changed.status, 1);
  assert.match(changed.stderr, /partenza 1: era 41 contro 40, ora 41 contro 40.5/);
  writeFileSync(join(into, 'gradi-1.json'), JSON.stringify({ race: 'gradi', seed: 1, current: 'alto', challenger: 40 }));
  assert.match(race('--collect', into).stderr, /gradi-1\.json non è il risultato di una partenza di «gradi»/);
  assert.equal(readFileSync(join(folder, 'races.jsonl'), 'utf8'), before, 'il registro resta com’era');
});
