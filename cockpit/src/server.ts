/**
 * La plancia sul proprio computer. Di suo risponde solo qui; con `lan` anche ai dispositivi di casa, che entrano con una
 * chiave. Serve soltanto ciò che è in catalogo, e prende ordini solo dalla propria pagina.
 */
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { createReadStream, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { networkInterfaces } from 'node:os';
import { extname, join } from 'node:path';
import { openPlan } from '../../method/plan.ts';
import { Desk, type Memory } from './overview.ts';
import { pageFiles } from './page.ts';
import { LoadMeter } from './load.ts';
import { prefer } from './preferences.ts';
import { Supervisor } from './supervisor.ts';
import { say, type Kind } from './voice.ts';
import { readWork } from './work.ts';

export interface CockpitOptions { root: string; folders: string[]; port: number; lan?: boolean; /** Opzioni in più per lo studio, per esempio `--no-images`. */ studio?: string[] }
export interface Cockpit { port: number; key: string; addresses: string[]; supervisor: Supervisor; close: () => Promise<void> }

const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.woff2': 'font/woff2', '.md': 'text/plain', '.mp4': 'video/mp4', '.webm': 'video/webm', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wasm': 'application/wasm' };
const typeOf = (name: string) => { const type = TYPES[extname(name).toLowerCase()] ?? 'application/octet-stream'; return /^text|json|javascript/.test(type) ? `${type}; charset=utf-8` : type; };
const LOCAL = ['127.0.0.1', 'localhost', '[::1]'];
const LARGEST = 20_000;
class Refused extends Error { readonly status: number; constructor(status: number, message: string) { super(message); this.status = status; } }

export async function openCockpit({ root, folders, port, lan = false, studio = [] }: CockpitOptions): Promise<Cockpit> {
  const desk = new Desk(root, folders);
  const projects = folders.map(desk.idOf);
  for (const id of projects) mkdirSync(desk.work(id), { recursive: true });
  const meter = new LoadMeter();
  const supervisor = new Supervisor({
    projects, work: desk.work, jobs: (id, hands) => desk.jobs(id, studio, hands), plan: (id) => openPlan(desk.folderOf(id)), budget: (id) => desk.budget(id), preferences: desk.preferences, load: () => meter.read(), measure: (id) => desk.measure(id), sign: (id) => readWork(desk.work(id))?.last_at ?? null,
    remember: (id) => desk.remember(id), dreamed: (id, before) => desk.dreamed(id, before as Memory),
  });
  const key = keyOf(join(root, 'runs', 'plancia.key'));
  const page = await pageFiles();
  const addresses = Object.values(networkInterfaces()).flat().filter((one) => one && one.family === 'IPv4' && !one.internal).map((one) => one!.address);

  const known = (id: unknown): string => { if (typeof id !== 'string' || !projects.includes(id)) throw new Refused(400, `progetto sconosciuto: ${String(id).slice(0, 80)}`); return id; };
  const ORDERS: Record<string, (body: Record<string, unknown>) => unknown> = {
    resume: ({ project }) => supervisor.resume(known(project)),
    pause: ({ project }) => supervisor.pause(known(project)),
    learn: ({ project }) => supervisor.learn(known(project)),
    develop: ({ project }) => supervisor.develop(known(project)),
    prefer: ({ pace, learn }) => { prefer(desk.preferenceFile, { pace, learn }); supervisor.tune(); },
    say: ({ project, kind, text }) => say(desk.voice(known(project)), { kind: kind as Kind, text: String(text ?? '') }),
  };

  async function answer(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const { method = 'GET', headers } = request;
    const host = headers.host ?? '';
    const name = host.replace(/:\d+$/, '');
    // Un sito può far puntare il proprio nome a questo computer: conta il nome con cui si è chiamati.
    if (!LOCAL.includes(name) && !(lan && addresses.includes(name))) throw new Refused(403, 'indirizzo non riconosciuto');
    const url = new URL(request.url ?? '/', `http://${host}`);
    const path = decodeURIComponent(url.pathname);
    if (!LOCAL.includes(name)) {
      const given = url.searchParams.get('chiave');
      if (given !== null && same(given, key)) return void response.writeHead(303, { location: '/', 'set-cookie': `plancia=${key}; HttpOnly; SameSite=Strict; Path=/; Max-Age=31536000` }).end();
      if (!same(/(?:^|; )plancia=([^;]*)/.exec(headers.cookie ?? '')?.[1] ?? '', key)) throw new Refused(401, 'serve la chiave: apri l’indirizzo scritto dalla plancia sul computer');
    }

    if (path.startsWith('/do/')) {
      if (method !== 'POST') throw new Refused(405, 'serve POST');
      if (headers.origin !== `http://${host}` || !headers['content-type']?.startsWith('application/json')) throw new Refused(403, 'gli ordini si danno solo dalla plancia');
      const order = ORDERS[path.slice(4)];
      if (!order) throw new Refused(404, 'ordine sconosciuto');
      const body = await read(request);
      try {
        await order(body);
      } catch (error) {
        throw error instanceof Refused ? error : new Refused(400, (error as Error).message);
      }
      return send(response, 'risposta.json', JSON.stringify({ ok: true }));
    }
    if (method !== 'GET' && method !== 'HEAD') throw new Refused(405, 'si può solo guardare');
    if (path === '/data/overview.json') return send(response, path, JSON.stringify(desk.overview(true, supervisor.heard)));
    const asset = page[path === '/' ? 'index.html' : path.slice(1)];
    if (asset) return send(response, path === '/' ? 'index.html' : path, asset);
    const [, area, id, file] = path.split('/');
    if (area === 'data' && (id === 'doc' || id === 'media') && file) {
      const material = desk.materials().find((one) => one.id === file && (one.kind === 'documento') === (id === 'doc'));
      if (material) return stream(request, response, material.path);
    }
    if (area === 'gioco' && id && file && projects.includes(id)) {
      const folder = join(desk.folderOf(id), 'dist');
      if (existsSync(folder) && readdirSync(folder).includes(file)) return stream(request, response, join(folder, file));
    }
    throw new Refused(404, 'non c’è');
  }

  const server = createServer((request, response) => {
    response.setHeader('x-content-type-options', 'nosniff');
    response.setHeader('referrer-policy', 'no-referrer');
    response.setHeader('cache-control', 'no-store');
    if (!request.url?.startsWith('/gioco/')) response.setHeader('content-security-policy', "default-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
    answer(request, response).catch((error: Error) => {
      if (response.headersSent) return void response.destroy();
      if (!(error instanceof Refused)) console.error(error);
      send(response, 'errore.json', JSON.stringify({ problem: error instanceof Refused ? error.message : 'errore interno: guarda il terminale della plancia' }), error instanceof Refused ? error.status : 500);
    });
  });
  await new Promise<void>((done, wrong) => { server.once('error', wrong); server.listen(port, lan ? '0.0.0.0' : '127.0.0.1', done); });
  return {
    port: (server.address() as AddressInfo).port, key, addresses, supervisor,
    close: async () => { await supervisor.close(); server.closeAllConnections(); await new Promise((done) => { server.close(done); }); },
  };
}

/** Sempre la stessa, così il telefono la ricorda. */
function keyOf(file: string): string {
  if (existsSync(file)) return readFileSync(file, 'utf8').trim();
  const key = randomBytes(18).toString('base64url');
  writeFileSync(file, key, { mode: 0o600 });
  return key;
}
const same = (a: string, b: string): boolean => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

async function read(request: IncomingMessage): Promise<Record<string, unknown>> {
  let text = '';
  for await (const part of request) { text += part; if (text.length > LARGEST) throw new Refused(413, 'troppo lungo'); }
  try {
    const body: unknown = JSON.parse(text);
    if (typeof body === 'object' && body !== null) return body as Record<string, unknown>;
  } catch { /* si spiega sotto */ }
  throw new Refused(400, 'ordine illeggibile');
}

function send(response: ServerResponse, name: string, body: string | Buffer, status = 200): void {
  response.writeHead(status, { 'content-type': typeOf(name), 'content-length': Buffer.byteLength(body) }).end(body);
}

/** Un file, o il pezzo che il lettore video chiede. */
function stream(request: IncomingMessage, response: ServerResponse, path: string): void {
  const { size } = statSync(path);
  const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.range ?? '');
  const headers = { 'content-type': typeOf(path), 'accept-ranges': 'bytes' };
  if (!range || (range[1] === '' && range[2] === '')) { response.writeHead(200, { ...headers, 'content-length': size }); if (size === 0) return void response.end(); return void createReadStream(path).pipe(response); }
  const from = range[1] === '' ? Math.max(0, size - Number(range[2])) : Number(range[1]);
  const to = range[1] === '' || range[2] === '' ? size - 1 : Math.min(Number(range[2]), size - 1);
  if (from > to) return void response.writeHead(416, { 'content-range': `bytes */${size}` }).end();
  response.writeHead(206, { ...headers, 'content-length': to - from + 1, 'content-range': `bytes ${from}-${to}/${size}` });
  createReadStream(path, { start: from, end: to }).pipe(response);
}
