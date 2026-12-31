import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import type { Step } from '../../method/plan.ts';
import { USUAL, type Preferences } from '../src/preferences.ts';
import type { Load } from '../src/load.ts';
import { Supervisor, minutesIn, readBeats, type Beat, type Jobs, type Stage } from '../src/supervisor.ts';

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
import { getPriority } from 'node:os';
import { onPause } from ${JSON.stringify(new URL('../../method/pause.ts', import.meta.url).href)};
const [file, steps] = process.argv.slice(2);
if (steps === 'rotto') { console.error('manca il modello'); process.exit(1); }
setTimeout(() => writeFileSync(file + '.precedenza', String(getPriority())), 60);
let n = existsSync(file) ? Number(readFileSync(file, 'utf8')) : 0;
const clock = setInterval(() => { writeFileSync(file, String(++n)); if (n >= Number(steps)) { clearInterval(clock); process.exit(0); } }, 15);
onPause(() => { clearInterval(clock); process.exit(3); });`);

let serial = 0;
function studio(steps: string, { projects = ['uno'], night = ['rivivere', 'variare'] as Stage[], place = join(folder, `studio${++serial}`), plan = [] as Step[], preferences = USUAL as Preferences, load = null as Load | null, measures = () => ({}) } = {}) {
  const world = { preferences, load, hands: 0, skip: 0 };
  const work = (project: string) => { const path = join(place, project); mkdirSync(path, { recursive: true }); return path; };
  const count = (project: string) => { const file = join(work(project), 'conto'); return existsSync(file) ? Number(readFileSync(file, 'utf8')) : 0; };
  const jobs = (project: string, hands: number): Jobs => ({
    day: [process.execPath, script, join(work(project), 'conto'), steps],
    night: night.map((stage) => ({ stage, command: [process.execPath, script, join(work(project), stage), '3'] })),
  });
  const supervisor = new Supervisor({
    projects, work, jobs: (project, hands) => { world.hands = hands; return jobs(project, hands); }, look: 20, listen: 20, plan: () => plan, preferences: () => world.preferences, load: async () => world.load, clock: () => Date.now() + world.skip,
    measure: (project) => ({ known: 0, surprises: 0, impasse: null, scores: { conto: count(project) }, ...measures() }),
  });
  const phases = (project = 'uno') => readBeats(work(project)).map(({ phase, stage }) => (stage ? `${phase}:${stage}` : phase));
  return { supervisor, place, work, count, phases, world };
}

test('finito il lavoro si impara, poi ci si riposa', async () => {
  const { supervisor, phases, work } = studio('5');
  supervisor.resume('uno');
  await until('riposo', () => phases().at(-1) === 'riposo');
  assert.deepEqual(phases(), ['sviluppo', 'apprendimento:rivivere', 'apprendimento:variare', 'apprendimento:risveglio', 'riposo']);
  assert.equal(readBeats(work('uno'))[1]!.because, 'il lavoro è finito');
  assert.ok(existsSync(join(work('uno'), 'risvegli.jsonl')), 'racconta che cosa ha imparato');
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

test('se la persona lo chiede si impara subito, poi si torna a sviluppare', async () => {
  const { supervisor, count, phases } = studio('4000');
  supervisor.resume('uno');
  await until('ha cominciato', () => count('uno') > 5);
  supervisor.learn('uno');
  await until('torna a sviluppare', () => phases().filter((phase) => phase === 'sviluppo').length === 2);
  assert.deepEqual(phases(), ['sviluppo', 'apprendimento:rivivere', 'apprendimento:variare', 'apprendimento:risveglio', 'sviluppo']);
  await supervisor.close();
});

test('il tempo di sviluppo si somma tra una sessione e l’altra: il computer spento in mezzo non conta', () => {
  const at = (hour: number, minute = 0) => new Date(Date.UTC(2026, 11, 31, hour, minute)).toISOString();
  const beats: Beat[] = [{ at: at(8), phase: 'apprendimento', stage: 'rivivere' }, { at: at(9), phase: 'sviluppo' }, { at: at(9, 50), phase: 'pausa' }, { at: at(17), phase: 'sviluppo' }];
  assert.equal(minutesIn(beats, 'sviluppo', ({ phase }) => phase === 'apprendimento', Date.parse(at(17, 40))), 90);
});

test('una pausa mentre si impara riprende da lì', async () => {
  const { supervisor, phases, work } = studio('2');
  writeFileSync(join(work('uno'), 'variare'), '-4000');
  supervisor.resume('uno');
  await until('impara', () => phases().at(-1) === 'apprendimento:variare');
  await supervisor.pause('uno');
  writeFileSync(join(work('uno'), 'variare'), '0');
  supervisor.resume('uno');
  await until('riposo', () => phases().at(-1) === 'riposo');
  assert.deepEqual(phases(), ['sviluppo', 'apprendimento:rivivere', 'apprendimento:variare', 'pausa', 'apprendimento:variare', 'apprendimento:risveglio', 'riposo']);
  await supervisor.close();
});

test('se è mancata la corrente riparte da solo; se lo ha fermato la persona, aspetta lei', async () => {
  const cut = studio('4000');
  writeFileSync(join(cut.work('uno'), 'ritmo.jsonl'), `${JSON.stringify({ at: '2026-12-30T22:00:00.000Z', phase: 'sviluppo' })}\n`);
  cut.supervisor.recover();
  await until('riparte', () => cut.count('uno') > 2);
  const [, gap] = readBeats(cut.work('uno'));
  assert.deepEqual([gap!.phase, gap!.at, gap!.because], ['pausa', '2026-12-30T22:00:00.000Z', 'il computer si è spento'], 'il tempo a computer spento non conta');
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
  assert.deepEqual(broken.phases(), ['sviluppo', 'pausa']);
  await broken.supervisor.close();
});

const PLAN: Step[] = [
  { name: 'Prima', aim: 'arriva a venti', until: { measure: 'conto', min: 20 }, learn: 'Perché venti?' },
  { name: 'Seconda', aim: 'arriva a centocinquanta', until: { measure: 'conto', min: 150 }, learn: 'Perché centocinquanta?' },
  { name: 'Ultima', aim: 'finisce', learn: 'Che cosa rifaremmo?' },
];
const lessons = (work: string) => readBeats(work).filter(({ asks }) => asks).map(({ because, asks }) => [because, asks]);

test('a ogni fase finita ci si ferma a imparare, con la domanda scritta nel piano', async () => {
  const { supervisor, work, phases } = studio('200', { plan: PLAN, night: ['rivivere'] });
  supervisor.resume('uno');
  await until('riposo', () => phases().at(-1) === 'riposo');
  assert.deepEqual(lessons(work('uno')), [['è finita una fase', ['Perché venti?']], ['è finita una fase', ['Perché centocinquanta?']], ['il lavoro è finito', ['Che cosa rifaremmo?']]]);
  const told = readFileSync(join(work('uno'), 'risvegli.jsonl'), 'utf8').trim().split('\n').map((line) => JSON.parse(line).asks);
  assert.deepEqual(told, [['Perché venti?'], ['Perché centocinquanta?'], ['Che cosa rifaremmo?']]);
  await supervisor.close();
});

test('uno stesso blocco si studia una volta sola; chi preferisce imparare alla fine non viene interrotto', async () => {
  let impasse: string | null = 'versione 3';
  const { supervisor, work, count, phases } = studio('4000', { measures: () => ({ impasse }), night: ['rivivere'] });
  supervisor.resume('uno');
  await until('ha imparato dal blocco', () => phases().filter((phase) => phase === 'sviluppo').length === 2);
  const after = count('uno');
  await until('va avanti', () => count('uno') > after + 10);
  assert.equal(lessons(work('uno')).length, 1);
  impasse = 'versione 5';
  await until('un blocco nuovo si studia', () => lessons(work('uno')).length === 2);
  await supervisor.close();

  const calm = studio('60', { plan: PLAN, measures: () => ({ impasse: 'x', surprises: 99 }), preferences: { ...USUAL, learn: 'fine' }, night: ['rivivere'] });
  calm.supervisor.resume('uno');
  await until('riposo', () => calm.phases().at(-1) === 'riposo');
  assert.deepEqual(lessons(calm.work('uno')), [['il lavoro è finito', PLAN.map(({ learn }) => learn)]], 'alla fine si risponde a tutte');
  await calm.supervisor.close();

  const never = studio('5', { preferences: { ...USUAL, learn: 'chiesto' } });
  never.supervisor.resume('uno');
  await until('riposo', () => never.phases().at(-1) === 'riposo');
  assert.deepEqual(never.phases(), ['sviluppo', 'riposo']);
  await never.supervisor.close();
});

test('lo studio dà la precedenza agli altri programmi, a meno che gli si dica di andare al massimo', async () => {
  for (const [pace, low] of [['cede', true], ['massimo', false]] as const) {
    const { supervisor, work, world } = studio('4000', { preferences: { ...USUAL, pace } });
    supervisor.resume('uno');
    const file = join(work('uno'), 'conto.precedenza');
    await until('dice la sua precedenza', () => existsSync(file) && readFileSync(file, 'utf8') !== '');
    assert.equal(Number(readFileSync(file, 'utf8')) > 0, low, pace);
    assert.ok(world.hands >= 1);
    await supervisor.close();
  }
});

test('se il computer serve ad altro si ferma da solo, e da solo riprende', async () => {
  const libero: Preferences = { ...USUAL, pace: 'libero' };
  const { supervisor, count, phases, work, world } = studio('100000', { preferences: libero, load: { cpu: 0, gpu: 0 } });
  supervisor.resume('uno');
  await until('ha cominciato', () => count('uno') > 5);
  world.load = { cpu: 0.9, gpu: 0 };
  await until('si ferma', () => phases().at(-1) === 'pausa');
  assert.deepEqual([readBeats(work('uno')).at(-1)!.by, readBeats(work('uno')).at(-1)!.because], ['carico', 'il computer serve ad altro']);
  assert.throws(() => supervisor.learn('uno'), /adesso non sta lavorando/);
  const stopped = count('uno');
  await soon(150);
  assert.equal(count('uno'), stopped);
  world.load = { cpu: 0.1, gpu: 0 };
  await until('riprende', () => count('uno') > stopped + 5);

  world.load = { cpu: 0.9, gpu: 0 };
  await until('si ferma ancora', () => phases().at(-1) === 'pausa');
  supervisor.resume('uno');
  await soon(300);
  assert.equal(phases().at(-1), 'sviluppo', 'la persona ha detto di riprendere lo stesso');
  await supervisor.close();
});

test('mentre aspetta il computer: la pausa della persona vale, e cambiare preferenza lo fa ripartire', async () => {
  const { supervisor, count, phases, work, world } = studio('100000', { preferences: { ...USUAL, pace: 'libero' }, load: { cpu: 1, gpu: null } });
  supervisor.resume('uno');
  await until('si ferma', () => phases().at(-1) === 'pausa');
  world.preferences = USUAL;
  const stopped = count('uno');
  await until('riparte', () => count('uno') > stopped + 3);
  world.preferences = { ...USUAL, pace: 'libero' };
  await until('si ferma ancora', () => readBeats(work('uno')).at(-1)!.by === 'carico');
  await supervisor.pause('uno');
  assert.equal(readBeats(work('uno')).at(-1)!.by, 'persona');
  const held = count('uno');
  world.load = { cpu: 0, gpu: null };
  await soon(250);
  assert.equal(count('uno'), held, 'chi è stato fermato da una persona aspetta lei');
  await supervisor.close();
});

test('un computer in sospensione non sta lavorando: quelle ore non contano né come sviluppo né come apprendimento', async () => {
  const { supervisor, count, phases, work, world } = studio('100000');
  supervisor.resume('uno');
  await until('ha cominciato', () => count('uno') > 5);
  world.skip = 8 * 3_600_000;
  await until('se ne accorge', () => phases().length === 3);
  const beats = readBeats(work('uno'));
  assert.deepEqual(phases(), ['sviluppo', 'pausa', 'sviluppo']);
  assert.equal(beats[1]!.because, 'il computer era in sospensione');
  assert.ok(minutesIn(beats, 'sviluppo', () => false, Date.now() + world.skip) < 1);
  const before = count('uno');
  await until('intanto il lavoro va avanti', () => count('uno') > before + 3);
  await supervisor.close();
});
