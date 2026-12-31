import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const folder = mkdtempSync(join(tmpdir(), 'pausa-'));
after(() => rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }));
const script = join(folder, 'lavoro.mjs');
writeFileSync(script, `import { onPause } from ${JSON.stringify(new URL('../pause.ts', import.meta.url).href)};
const busy = setInterval(() => {}, 1000);
onPause(() => { clearInterval(busy); console.log('salvo'); process.exitCode = 3; });
process.send?.('pronto');`);
const start = () => fork(script, { stdio: ['ignore', 'pipe', 'inherit', 'ipc'] });
const said = (child: ReturnType<typeof start>) => { let text = ''; child.stdout!.on('data', (part) => { text += part; }); return () => text; };

test('chi ha avviato il lavoro può metterlo in pausa con un messaggio: su Windows i segnali non arrivano', async () => {
  const child = start();
  const output = said(child);
  child.once('message', () => child.send('pausa'));
  assert.equal(await new Promise((done) => { child.once('exit', done); }), 3);
  assert.match(output(), /salvo/);
});

test('se chi lo ha avviato sparisce, il lavoro si mette in pausa da solo', async () => {
  const child = start();
  const output = said(child);
  child.once('message', () => child.disconnect());
  assert.equal(await new Promise((done) => { child.once('exit', done); }), 3);
  assert.match(output(), /salvo/);
});

test('ascoltare non tiene in vita un lavoro finito', async () => {
  const quick = join(folder, 'breve.mjs');
  writeFileSync(quick, `import { onPause } from ${JSON.stringify(new URL('../pause.ts', import.meta.url).href)};\nonPause(() => {});`);
  const child = fork(quick, { stdio: ['ignore', 'inherit', 'inherit', 'ipc'] });
  assert.equal(await new Promise((done) => { child.once('exit', done); }), 0);
});

test('anche la raccolta delle prove si ferma subito: rifarla non fa danni', async () => {
  const project = join(folder, 'progetto');
  mkdirSync(project);
  const slow = join(project, 'lenta.mjs');
  writeFileSync(slow, "import { writeFileSync } from 'node:fs'; writeFileSync(process.argv[2] + '/partita', ''); setTimeout(() => {}, 60000);");
  writeFileSync(join(project, 'method.json'), JSON.stringify({ project: 'Lento', collect: ['node', slow] }));
  const child = fork(fileURLToPath(new URL('../cli.ts', import.meta.url)), [project, '--collect'], { stdio: ['ignore', 'ignore', 'inherit', 'ipc'] });
  while (!existsSync(join(project, 'partita'))) await new Promise((done) => { setTimeout(done, 30); });
  const asked = Date.now();
  child.send('pausa');
  assert.equal(await new Promise((done) => { child.once('exit', done); }), 3);
  assert.ok(Date.now() - asked < 3000, `${Date.now() - asked} ms`);
});
