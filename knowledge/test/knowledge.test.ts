import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { Library, type Concepts } from '../search.ts';
import { splitMarkdown } from '../sections.ts';

const CONCEPTS: Concepts = {
  'vicoli-ciechi': { label: 'Vicoli ciechi', words: ['vicolo cieco', 'vicoli ciechi', "vie d'uscita", 'intrappolato'] },
  volume: { label: 'Volume', words: ['loudness', 'volume', 'cuffie'] },
};
const NOTES = [
  '# Regole', '', '## Uscite', 'Le vie d’uscita si cercano con una visita del livello. Senza vie d’uscita il livello non passa.', '',
  '## Suono', 'Il loudness si misura in LUFS. Il loudness non è il picco.', '', '## Suono', 'Seconda sezione con lo stesso titolo.', '',
  '## Codice', '```sh', '# questo è un commento, non un titolo', '```', '### Dettaglio', 'Resta separato.', '#### Più in fondo', 'Resta con il dettaglio.',
].join('\n');
const DECISIONS = ['## ADR-001: vecchia scelta', '', '**Stato:** Sostituita da ADR-002.', '', 'Il colore dei tetti è blu.', '', '## ADR-002: nuova scelta', '', '**Stato:** Accettata il 2026-12-30.', '', 'Il colore dei tetti è arancio.'].join('\n');
const sections = [...splitMarkdown('musica', 'docs/regole.md', NOTES), ...splitMarkdown('gioco', 'docs/adr.md', DECISIONS)];
const library = new Library(sections, CONCEPTS);

test('le sezioni seguono i titoli, non i commenti nel codice, e ogni indirizzo è unico', () => {
  assert.deepEqual(sections.map(({ id }) => id), ['musica:docs/regole.md#uscite', 'musica:docs/regole.md#suono', 'musica:docs/regole.md#suono-2', 'musica:docs/regole.md#codice', 'musica:docs/regole.md#dettaglio', 'gioco:docs/adr.md#adr-001-vecchia-scelta', 'gioco:docs/adr.md#adr-002-nuova-scelta']);
  assert.match(sections[4]!.text, /Più in fondo/);
  assert.equal(sections[0]!.line, 3);
  assert.deepEqual(sections[4]!.trail, ['Regole', 'Codice', 'Dettaglio']);
});

test('chi dice «vicolo cieco» trova chi ha scritto «vie d’uscita»', () => {
  const ask = 'il giocatore è intrappolato in un vicolo cieco?';
  assert.equal(library.search({ text: ask })[0]?.id, 'musica:docs/regole.md#uscite');
  assert.deepEqual(library.search({ text: ask }, { useConcepts: false }), [], 'senza i concetti non ha parole in comune');
});

test('una decisione sostituita viene dopo quella in vigore, e lo stato si vede', () => {
  const hits = library.search({ text: 'colore dei tetti' });
  assert.deepEqual(hits.map(({ id }) => id), ['gioco:docs/adr.md#adr-002-nuova-scelta', 'gioco:docs/adr.md#adr-001-vecchia-scelta']);
  assert.match(hits[1]!.status!, /Sostituita/);
});

test('i filtri per progetto e concetto escludono il resto; parole vuote non trovano niente', () => {
  assert.deepEqual(library.search({ text: 'colore dei tetti', project: 'musica' }), []);
  assert.deepEqual(library.search({ text: 'picco', concept: 'volume' }).map(({ id }) => id), ['musica:docs/regole.md#suono']);
  assert.deepEqual(library.search({ text: 'che cosa è di' }), []);
  assert.deepEqual(library.search({ text: '"; DROP TABLE pages; --' }), [], 'la domanda è testo, non un comando');
});

test('le sezioni lunghe si leggono a pagine senza perdere niente', () => {
  const words = Array.from({ length: 1500 }, (_, index) => `p${index}`).join(' ');
  const long = new Library(splitMarkdown('x', 'a.md', `# Lungo\n${words}`), {});
  const pages = [1, 2, 3].map((page) => long.read('x:a.md#lungo', page)!);
  assert.equal(pages[0]!.pages, 3);
  assert.equal(pages.map(({ text }) => text).join(''), words);
  assert.equal(long.read('x:a.md#lungo', 99)!.page, 3);
  assert.equal(long.read('x:niente'), null);
});

test('la porta MCP risponde a un programma esterno e su stdout scrive solo messaggi', { timeout: 60_000 }, async () => {
  const server = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', fileURLToPath(new URL('../mcp.ts', import.meta.url))], { stdio: ['pipe', 'pipe', 'inherit'] });
  try {
    const waiting = new Map<number, (message: { result: Record<string, unknown> }) => void>();
    createInterface(server.stdout).on('line', (line) => { const message = JSON.parse(line); waiting.get(message.id)?.(message); });
    const send = (message: object) => server.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', ...message })}\n`);
    const ask = (id: number, method: string, params: object) => new Promise<Record<string, any>>((done) => { waiting.set(id, ({ result }) => done(result)); send({ id, method, params }); });
    const hello = await ask(1, 'initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'prova', version: '1' } });
    assert.equal(hello['serverInfo'].name, 'dreamforge-studio');
    send({ method: 'notifications/initialized' });
    const { tools } = await ask(2, 'tools/list', {});
    assert.deepEqual(tools.map(({ name }: { name: string }) => name).sort(), ['list_concepts', 'outline_docs', 'read_section', 'search_docs']);
    for (const { annotations } of tools) assert.equal(annotations.readOnlyHint, true);
    const found = await ask(3, 'tools/call', { name: 'search_docs', arguments: { question: 'chi gioca può restare intrappolato?', project: 'dreamforge' } });
    assert.match(found['content'][0].text, /adr-018/);
    const missing = await ask(4, 'tools/call', { name: 'read_section', arguments: { id: 'dreamforge:../../etc/passwd#x' } });
    assert.equal(missing['isError'], true);
  } finally {
    server.kill();
  }
});
