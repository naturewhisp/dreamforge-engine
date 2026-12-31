import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import type { Overview } from '../src/overview.ts';
import { openCockpit } from '../src/server.ts';

const root = mkdtempSync(join(tmpdir(), 'server-'));
const here = fileURLToPath(new URL('../../', import.meta.url));
mkdirSync(join(root, 'docs'));
cpSync(join(here, 'docs/02_roadmap_implementazione_agent_native_graphics_engine.md'), join(root, 'docs/02_roadmap_implementazione_agent_native_graphics_engine.md'));
mkdirSync(join(root, 'gioco/dist'), { recursive: true });
writeFileSync(join(root, 'gioco/method.json'), JSON.stringify({ project: 'Il gioco' }));
writeFileSync(join(root, 'gioco/dist/index.html'), '<p>si gioca</p>');
writeFileSync(join(root, 'gioco/note.md'), '# Appunti\n\n<script>alert(1)</script>');
writeFileSync(join(root, 'gioco/film.mp4'), '0123456789');
writeFileSync(join(root, 'segreto.txt'), 'non si legge');

const local = await openCockpit({ root, folders: ['gioco'], port: 0 });
const shared = await openCockpit({ root, folders: ['gioco'], port: 0, lan: true });
after(async () => { await local.close(); await shared.close(); rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); });

interface Reply { status: number; headers: Record<string, string | string[] | undefined>; body: string }
const ask = (port: number, path: string, { method = 'GET', headers = {}, body }: { method?: string; headers?: Record<string, string>; body?: unknown } = {}) => new Promise<Reply>((done, wrong) => {
  const call = request({ host: '127.0.0.1', port, path, method, headers: { ...(body === undefined ? {} : { 'content-type': 'application/json' }), ...headers } }, (reply) => {
    let text = '';
    reply.on('data', (part) => { text += part; }).on('end', () => done({ status: reply.statusCode!, headers: reply.headers, body: text }));
  });
  call.on('error', wrong);
  call.end(body === undefined ? undefined : JSON.stringify(body));
});
const own = (port: number) => ({ origin: `http://127.0.0.1:${port}` });
const overview = async () => JSON.parse((await ask(local.port, '/data/overview.json')).body) as Overview;

test('mostra il quadro, i documenti e i filmati, e dei filmati anche un pezzo solo', async () => {
  assert.match((await ask(local.port, '/')).body, /<main/);
  const { projects: [project], roadmap, live } = await overview();
  assert.ok(live && roadmap.length === 10);
  assert.equal(project!.name, 'Il gioco');
  assert.equal(project!.creates, false, 'senza mandato può solo imparare');
  const [film, note] = project!.materials;
  assert.equal((await ask(local.port, `/data/doc/${note!.id}`)).body, '# Appunti\n\n<script>alert(1)</script>');
  const piece = await ask(local.port, `/data/media/${film!.id}`, { headers: { range: 'bytes=2-4' } });
  assert.deepEqual([piece.status, piece.body, piece.headers['content-range']], [206, '234', 'bytes 2-4/10'], 'senza, sul telefono il video non parte');
  assert.equal((await ask(local.port, `/data/media/${film!.id}`, { headers: { range: 'bytes=99-' } })).status, 416);
  assert.equal((await ask(local.port, `/${project!.game}`)).body, '<p>si gioca</p>');
});

test('serve solo ciò che ha in catalogo', async () => {
  for (const path of ['/data/doc/../../segreto.txt', '/data/doc/segreto.txt', '/gioco/gioco/..%2fmethod.json', '/gioco/gioco/%2e%2e/%2e%2e/segreto.txt', '/data/media/xxx.mp4', '/package.json'])
    assert.equal((await ask(local.port, path)).status, 404, path);
});

test('nessun’altra pagina aperta nel browser può comandare la squadra', async () => {
  const body = { project: 'gioco', kind: 'idea', text: 'prova' };
  assert.equal((await ask(local.port, '/do/say', { method: 'POST', body })).status, 403, 'senza dire da dove viene');
  assert.equal((await ask(local.port, '/do/say', { method: 'POST', body, headers: { origin: 'https://altro.example' } })).status, 403);
  assert.equal((await ask(local.port, '/data/overview.json', { headers: { host: 'altro.example' } })).status, 403, 'un nome che punta qui per trucco');
  assert.equal((await ask(local.port, '/do/say', { headers: own(local.port) })).status, 405);
});

test('le indicazioni arrivano, e gli errori si spiegano', async () => {
  const send = (path: string, body: unknown) => ask(local.port, path, { method: 'POST', body, headers: own(local.port) });
  assert.equal((await send('/do/say', { project: 'gioco', kind: 'osservazione', text: 'Qui mi annoio' })).status, 200);
  const { projects: [project] } = await overview();
  assert.deepEqual(project!.indications.map(({ text, status }) => [text, status]), [['Qui mi annoio', 'ricevuta']]);
  assert.match(readFileSync(join(root, 'runs/gioco/indicazioni.jsonl'), 'utf8'), /Qui mi annoio/);
  const refused = await send('/do/say', { project: 'gioco', kind: 'idea', text: '' });
  assert.deepEqual([refused.status, JSON.parse(refused.body).problem], [400, 'l’indicazione è vuota']);
  assert.equal((await send('/do/learn', { project: 'gioco' })).status, 400);
  assert.equal((await send('/do/resume', { project: '../altro' })).status, 400);
  assert.equal((await send('/do/niente', { project: 'gioco' })).status, 404);
});

test('le preferenze valgono per questo computer: si cambiano, restano, e quelle inventate si rifiutano', async () => {
  const send = (body: unknown) => ask(local.port, '/do/prefer', { method: 'POST', body, headers: own(local.port) });
  assert.deepEqual((await overview()).preferences, { pace: 'cede', learn: 'fasi' });
  assert.equal((await send({ pace: 'libero' })).status, 200);
  assert.equal((await send({ learn: 'fine' })).status, 200);
  assert.deepEqual((await overview()).preferences, { pace: 'libero', learn: 'fine' });
  assert.equal((await send({ pace: 'a palla' })).status, 400);
  writeFileSync(join(root, 'runs/preferenze.json'), '{ rovinato');
  assert.deepEqual((await overview()).preferences, { pace: 'cede', learn: 'fasi' }, 'un file rovinato non ferma niente');
});

test('il piano si vede fase per fase, con ciò che si vuole imparare', async () => {
  writeFileSync(join(root, 'gioco/plan.json'), JSON.stringify({ steps: [{ name: 'Regge', aim: 'sta in piedi', until: { measure: 'level_score', min: 0.5 }, learn: 'Che cosa cedeva?' }, { name: 'Finita', aim: 'non resta niente da togliere', learn: 'Che cosa rifaremmo?' }] }));
  const { projects: [project] } = await overview();
  assert.deepEqual(project!.plan.map(({ name, state, until }) => [name, state, until]), [['Regge', 'adesso', 'Finisce a voto 50'], ['Finita', 'dopo', 'La giudica una persona']]);
});

test('sulla rete di casa serve la chiave, una volta sola', async () => {
  const lan = { host: `${shared.addresses[0] ?? '192.168.1.2'}:${shared.port}` };
  if (shared.addresses.length === 0) return;
  assert.equal((await ask(shared.port, '/data/overview.json', { headers: lan })).status, 401);
  assert.equal((await ask(shared.port, '/?chiave=sbagliata', { headers: lan })).status, 401);
  const entered = await ask(shared.port, `/?chiave=${shared.key}`, { headers: lan });
  assert.equal(entered.status, 303);
  const cookie = String(entered.headers['set-cookie']);
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /SameSite=Strict/);
  assert.equal((await ask(shared.port, '/data/overview.json', { headers: { ...lan, cookie: cookie.split(';')[0]! } })).status, 200);
});
