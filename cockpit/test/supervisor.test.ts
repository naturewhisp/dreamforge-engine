import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { HABITS } from '../../method/rhythm.ts';
import { Supervisor, minutesIn, readBeats, type Beat, type Jobs } from '../src/supervisor.ts';

const folder = mkdtempSync(join(tmpdir(), 'ritmo-'));
after(() => rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }));
const soon = (ms: number) => new Promise((done) => { setTimeout(done, ms); });
async function until(what: string, check: () => boolean): Promise<void> {
  for (let tries = 0; tries < 400; tries++) { if (check()) return; await soon(25); }
  assert.fail(`non è mai successo: ${what}`);
}

/** Un lavoro finto: conta fino a `steps`, un numero ogni 15 ms, e se lo si ferma riprende da dove era. */
const script = join(folder, 'conta.mjs');
writeFileSync(script, `import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { onPause } from ${JSON.stringify(new URL('../../method/pause.ts', import.meta.url).href)};
const [file, steps] = process.argv.slice(2);
if (steps === 'rotto') { console.error('manca il modello'); process.exit(1); }
let n = existsSync(file) ? Number(readFileSync(file, 'utf8')) : 0;
const clock = setInterval(() => { writeFileSync(file, String(++n)); if (n >= Number(steps)) { clearInterval(clock); process.exit(0); } }, 15);
onPause(() => { clearInterval(clock); process.exit(3); });`);

let serial = 0;
function studio(steps: string, { projects = ['uno'], night = ['rivivere', 'variare'] as const, place = join(folder, `studio${++serial}`), habits = HABITS } = {}) {
  const work = (project: string) => { const path = join(place, project); mkdirSync(path, { recursive: true }); return path; };
  const count = (project: string) => { const file = join(work(project), 'conto'); return existsSync(file) ? Number(readFileSync(file, 'utf8')) : 0; };
  const jobs = (project: string): Jobs => ({
    day: [process.execPath, script, join(work(project), 'conto'), steps],
    night: night.map((stage) => ({ stage, command: [process.execPath, script, join(work(project), stage), '3'] })),
  });
  const supervisor = new Supervisor({ projects, work, jobs, habits, look: 20, measure: () => ({ known: 0, surprises: 0, stuck: false }) });
  const phases = (project = 'uno') => readBeats(work(project)).map(({ phase, stage }) => (stage ? `${phase}:${stage}` : phase));
  return { supervisor, place, work, count, phases };
}

test('finito il lavoro del giorno si sogna, poi ci si riposa', async () => {
  const { supervisor, phases, work } = studio('5');
  supervisor.resume('uno');
  await until('riposo', () => phases().at(-1) === 'riposo');
  assert.deepEqual(phases(), ['veglia', 'sonno:rivivere', 'sonno:variare', 'sonno:risveglio', 'riposo']);
  assert.equal(readBeats(work('uno'))[1]!.because, 'il lavoro del giorno è finito');
  assert.ok(existsSync(join(work('uno'), 'risvegli.jsonl')), 'al risveglio racconta la notte');
  await supervisor.close();
});

test('in pausa non si perde niente: si riprende da dove si era', async () => {
  const { supervisor, count, phases } = studio('400');
  supervisor.resume('uno');
  await until('ha cominciato', () => count('uno') > 5);
  await supervisor.pause('uno');
  const stopped = count('uno');
  assert.equal(phases().at(-1), 'pausa');
  await soon(100);
  assert.equal(count('uno'), stopped, 'in pausa non lavora nessuno');
  supervisor.resume('uno');
  await until('va avanti', () => count('uno') > stopped + 3);
  await supervisor.close();
});

test('se la persona manda a dormire si sogna subito, poi si torna a creare', async () => {
  const { supervisor, count, phases } = studio('4000');
  supervisor.resume('uno');
  await until('ha cominciato', () => count('uno') > 5);
  supervisor.sleep('uno');
  await until('si è svegliato', () => phases().filter((phase) => phase === 'veglia').length === 2);
  assert.deepEqual(phases(), ['veglia', 'sonno:rivivere', 'sonno:variare', 'sonno:risveglio', 'veglia']);
  await supervisor.close();
});

test('il tempo di veglia si somma tra una sessione e l’altra: il computer spento in mezzo non conta', () => {
  const at = (hour: number, minute = 0) => new Date(Date.UTC(2026, 11, 31, hour, minute)).toISOString();
  const beats: Beat[] = [{ at: at(8), phase: 'sonno', stage: 'rivivere' }, { at: at(9), phase: 'veglia' }, { at: at(9, 50), phase: 'pausa' }, { at: at(17), phase: 'veglia' }];
  assert.equal(minutesIn(beats, 'veglia', ({ phase }) => phase === 'sonno', Date.parse(at(17, 40))), 90);
});

test('una pausa di notte riprende la notte, dal punto in cui era', async () => {
  const { supervisor, phases, work } = studio('2');
  writeFileSync(join(work('uno'), 'variare'), '-4000');
  supervisor.resume('uno');
  await until('sogna', () => phases().at(-1) === 'sonno:variare');
  await supervisor.pause('uno');
  writeFileSync(join(work('uno'), 'variare'), '0');
  supervisor.resume('uno');
  await until('riposo', () => phases().at(-1) === 'riposo');
  assert.deepEqual(phases(), ['veglia', 'sonno:rivivere', 'sonno:variare', 'pausa', 'sonno:variare', 'sonno:risveglio', 'riposo']);
  await supervisor.close();
});

test('se è mancata la corrente riparte da solo; se lo ha fermato la persona, aspetta lei', async () => {
  const cut = studio('4000');
  writeFileSync(join(cut.work('uno'), 'ritmo.jsonl'), `${JSON.stringify({ at: '2026-12-30T22:00:00.000Z', phase: 'veglia' })}\n`);
  cut.supervisor.recover();
  await until('riparte', () => cut.count('uno') > 2);
  const [, gap] = readBeats(cut.work('uno'));
  assert.deepEqual([gap!.phase, gap!.at, gap!.because], ['pausa', '2026-12-30T22:00:00.000Z', 'il computer si è spento'], 'il tempo a computer spento non è veglia');
  await cut.supervisor.pause('uno');

  const again = studio('4000', { place: cut.place });
  const before = again.count('uno');
  again.supervisor.recover();
  await soon(150);
  assert.equal(again.count('uno'), before);
  await again.supervisor.close();

  const closed = studio('4000');
  closed.supervisor.resume('uno');
  await until('ha cominciato', () => closed.count('uno') > 2);
  await closed.supervisor.close();
  assert.equal(readBeats(closed.work('uno')).at(-1)!.because, 'la plancia è stata chiusa');
  const reopened = studio('4000', { place: closed.place });
  const was = reopened.count('uno');
  reopened.supervisor.recover();
  await until('riparte alla riapertura', () => reopened.count('uno') > was + 2);
  await reopened.supervisor.close();
});

test('un progetto alla volta, e un errore si ferma e si spiega invece di riprovare all’infinito', async () => {
  const { supervisor, count } = studio('4000', { projects: ['uno', 'due'] });
  supervisor.resume('uno');
  await until('ha cominciato', () => count('uno') > 2);
  assert.throws(() => supervisor.resume('due'), /sta già lavorando «uno»/);
  assert.throws(() => supervisor.resume('tre'), /progetto sconosciuto/);
  await supervisor.close();
  const broken = studio('rotto');
  broken.supervisor.resume('uno');
  await until('si ferma', () => broken.phases().at(-1) === 'pausa');
  assert.match(readBeats(broken.work('uno')).at(-1)!.because!, /errore: manca il modello/);
  await soon(150);
  assert.deepEqual(broken.phases(), ['veglia', 'pausa']);
  await broken.supervisor.close();
});
