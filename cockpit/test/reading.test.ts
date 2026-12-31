import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { Kernel } from '../../agent-runtime/src/kernel/kernel.ts';
import { Store } from '../../agent-runtime/src/kernel/store.ts';
import { newRun, options } from '../../agent-runtime/test/kernel_helpers.ts';
import { readLibrary } from '../src/library.ts';
import { readRoadmap } from '../src/roadmap.ts';
import { fold, say } from '../src/voice.ts';
import { readWork } from '../src/work.ts';

const folder = mkdtempSync(join(tmpdir(), 'plancia-'));
after(() => rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }));

test('la roadmap si legge dal documento: che cosa è fatto, dove siamo, che cosa manca', () => {
  const milestones = readRoadmap(`# Roadmap
## 1. Percorso
| Milestone | Risultato |
|---|---|
| **M0** | Contratti | 
## 2. M0: contratti
**Stato al 2026-12-27:** completata, tranne una misura. Dettagli in \`06.md\`.
**Obiettivo:** poter dire con certezza se è corretto.
**Attività**
1. Scrivere gli schemi.
2. Provarli.
## 3. M1: gioco
### M1a: livello
**Stato al 2026-12-27:** completata.
## 4. M2: primo agente
**Obiettivo:** un solo agente.
**Attività**
1. Collegare il \`server\` ([nota](x.md)).
**Criteri di uscita**
- memoria entro 10 GB;
## 7. Milestone opzionali
### M5: adapter
**Condizione:** il resto non migliora più.
## 8. Rischi principali
1. Non è un'attività.
`);
  assert.deepEqual(milestones.map(({ id, state }) => [id, state]), [['M0', 'fatta'], ['M1a', 'fatta'], ['M2', 'adesso'], ['M5', 'se serve']]);
  assert.equal(milestones[0]!.note, 'completata, tranne una misura');
  assert.deepEqual(milestones[2]!.steps, ['Collegare il server (nota).']);
  assert.deepEqual(milestones[2]!.exits, ['memoria entro 10 GB']);
  assert.equal(milestones[2]!.goal, 'un solo agente.');
});

test('la roadmap vera ha tutte le tappe, in ordine', async () => {
  const { readFileSync } = await import('node:fs');
  const milestones = readRoadmap(readFileSync(new URL('../../docs/02_roadmap_implementazione_agent_native_graphics_engine.md', import.meta.url), 'utf8'));
  assert.deepEqual(milestones.map(({ id }) => id), ['M0', 'M1a', 'M1b', 'M2', 'M3', 'M4', 'M5', 'M6', 'M7', 'M8']);
  assert.equal(milestones.at(-1)!.state, 'dopo', 'la meta finale non è facoltativa');
  assert.deepEqual([milestones.at(-1)!.steps.length, milestones.at(-1)!.exits.length], [4, 4]);
  assert.equal(milestones.filter(({ state }) => state === 'adesso').length, 1);
  assert.ok(milestones.find(({ id }) => id === 'M2')!.steps.length > 5);
});

test('il materiale: documenti con il loro titolo, filmati prima di tutto, partite con data ed esito', () => {
  const project = join(folder, 'gioco');
  for (const place of ['lessons', 'music', 'playtests', 'node_modules/x', 'dist']) mkdirSync(join(project, place), { recursive: true });
  writeFileSync(join(project, 'lessons', '001_a.md'), '# Combinare, non aggiungere\n\nTesto.');
  writeFileSync(join(project, 'node_modules/x', 'README.md'), '# Non mio');
  writeFileSync(join(project, 'partita.mp4'), 'finto');
  writeFileSync(join(project, 'music', 'tema.mp3'), 'finto');
  writeFileSync(join(project, 'dist', 'index.html'), '<p>gioco</p>');
  const record = { inputs: [], outcome: { status: 'completed', ticks: 2532, deaths: 2, collected: ['a'] }, record_id: 'p1' };
  writeFileSync(join(project, 'playtests', 'archivio.jsonl'), `${JSON.stringify({ id: 'p1', data: { label: 'Con te', record, saved_at: '2026-12-31T07:12:33Z' } })}\n`);
  const library = readLibrary([{ folder: project, group: 'gioco' }]);
  assert.deepEqual(library.items.map(({ kind, title }) => [kind, title]), [['video', 'partita'], ['audio', 'tema'], ['documento', 'Combinare, non aggiungere']]);
  assert.deepEqual(library.plays, [{ id: 'p1', label: 'Con te', at: '2026-12-31T07:12:33Z', seconds: 42.2, finished: true, falls: 2 }]);
  assert.equal(library.game, join(project, 'dist'));
  assert.equal(new Set(library.items.map(({ id }) => id)).size, 3, 'ogni pezzo ha un nome suo');
});

test('le indicazioni: le parole restano quelle, il seguito si aggiunge', () => {
  const file = join(folder, 'indicazioni.jsonl');
  const first = say(file, { kind: 'osservazione', text: '  Qui mi annoio.  ' }, new Date('2026-12-31T08:00:00Z'));
  say(file, { kind: 'idea', text: 'Musica a tempo' }, new Date('2026-12-31T08:01:00Z'));
  writeFileSync(file, `${JSON.stringify({ id: first.id, at: '2026-12-31T09:00:00.000Z', status: 'adottata', note: 'ostacoli nei tratti vuoti' })}\n`, { flag: 'a' });
  assert.deepEqual(fold(file).map(({ text, kind, status, note }) => [text, kind, status, note]), [['Musica a tempo', 'idea', 'ricevuta', undefined], ['Qui mi annoio.', 'osservazione', 'adottata', 'ostacoli nei tratti vuoti']]);
  assert.throws(() => say(file, { kind: 'ordine' as 'idea', text: 'x' }), /tipo sconosciuto/);
  assert.throws(() => say(file, { kind: 'idea', text: ' ' }), /vuota/);
  assert.throws(() => say(file, { kind: 'idea', text: 'x'.repeat(4001) }), /troppo lunga/);
  assert.deepEqual(fold(join(folder, 'niente.jsonl')), []);
});

test('senza un registro non c’è un lavoro da raccontare', () => {
  assert.equal(readWork(join(folder, 'vuota')), null);
});

test('chi sta facendo che cosa, letto dal registro mentre il lavoro va avanti', async () => {
  const place = join(folder, 'lavoro');
  mkdirSync(place);
  const store = new Store(join(place, 'studio.sqlite'));
  const kernel = Kernel.start(options(store), newRun());
  const seen = new Set<string>();
  for (let step = 0; step < 40 && !kernel.state.ended; step++) {
    const work = readWork(place)!;
    seen.add(work.now!.who);
    if (work.now!.who === 'architect') assert.match(work.now!.doing, /tentativo \d+/);
    await kernel.step();
  }
  assert.deepEqual([...seen].sort(), ['architect', 'critic', 'director', 'verificatore']);
  await kernel.run();
  const done = readWork(place)!;
  assert.equal(done.now, null, 'a lavoro finito nessuno sta facendo niente');
  assert.equal(done.simulated, true, 'finché non c’è un modello, si dice');
  assert.equal(done.ended, kernel.state.ended);
  assert.equal(done.versions.at(-1)!.total, kernel.state.evaluation.total);
  assert.equal(done.versions.length, kernel.state.versions.length);
  assert.ok(done.versions.slice(1).every(({ why }) => why.length > 5), 'ogni versione dice perché c’è');
  assert.ok(done.diary.length > 0 && done.diary.length <= 40);
  assert.ok(done.diary.every(({ text, at }) => text.length > 0 && !Number.isNaN(Date.parse(at))));
  assert.doesNotMatch(done.diary.map(({ text }) => text).join(' '), /att_\d|task_\d|undefined|sha256/, 'niente sigle interne');
  assert.ok(done.budget.tasks.used <= done.budget.tasks.limit);
  store.close();
});
