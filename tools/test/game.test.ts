/** Un gioco è una cartella a sé, fuori da questo repository. Qui si prova con quello dimostrativo. */
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { buildGame, openGame } from '../game.ts';

const DEMO = fileURLToPath(new URL('../../examples/demo_game', import.meta.url));
const copy = (): string => { const folder = mkdtempSync(join(tmpdir(), 'game-')); cpSync(DEMO, folder, { recursive: true }); return folder; };
const change = (folder: string, file: string, edit: (content: any) => void): void => {
  const content = JSON.parse(readFileSync(join(folder, file), 'utf8'));
  edit(content);
  writeFileSync(join(folder, file), JSON.stringify(content));
};

test('il gioco dimostrativo si apre: impronte giuste, e le partite mostrate arrivano davvero in fondo', () => {
  const game = openGame(DEMO);
  assert.equal(game.versions.length, 2);
  assert.equal(game.trial, null);
});

test('il prototipo mostra ciò che è stato misurato', () => {
  const game = openGame(fileURLToPath(new URL('../../examples/tetti-al-tramonto', import.meta.url)));
  assert.deepEqual(game.versions.map(({ label, total }) => [label, Math.round(total * 100)]), [['Prima', 34], ['A metà', 60], ['Da sola', 89], ['Con te', 89]]);
});

test('un livello cambiato dopo la misura, una partita che non arriva e regole diverse vengono rifiutati', () => {
  const touched = copy();
  change(touched, 'levels/versions.json', (versions) => { versions[0].level.scene.entities[1].transform.position[0] += 0.5; });
  assert.throws(() => openGame(touched), /impronta/);

  const short = copy();
  change(short, 'levels/versions.json', (versions) => { versions[1].tour.tape.length = 1; });
  assert.throws(() => openGame(short), /non arriva al traguardo/);

  const old = copy();
  change(old, 'dreamforge.json', (manifest) => { manifest.rules_version = '0.0.1'; });
  assert.throws(() => openGame(old), /regole 0\.0\.1/);
});

test('una prova può usare un livello già misurato, con la sua inclinazione e la sua scaletta', () => {
  const folder = copy();
  const trial = (edit: (trial: any) => void = () => {}) => {
    const content = { trial_id: 'vista', open: true, lead: 'Due viste.', order: ['A', 'B'], levels: [{ label: 'A', version: 'Dopo', tilt: 0.4 }, { label: 'B', version: 'Dopo', tilt: 0.6 }] };
    edit(content);
    writeFileSync(join(folder, 'levels/trial.json'), JSON.stringify(content));
  };
  const { versions } = openGame(DEMO);
  change(folder, 'dreamforge.json', (manifest) => { manifest.trial = 'levels/trial.json'; });
  trial((content) => { for (const level of content.levels) level.version = versions[1]!.label; });
  const { levels } = openGame(folder).trial!;
  assert.deepEqual(levels.map(({ label, level_hash, tilt }) => [label, level_hash, tilt]), [['A', versions[1]!.level_hash, 0.4], ['B', versions[1]!.level_hash, 0.6]]);
  assert.deepEqual(levels[0]!.level, versions[1]!.level);
  trial((content) => { content.levels[0].version = 'mai vista'; });
  assert.throws(() => openGame(folder), /mai vista/);
  trial((content) => { for (const level of content.levels) level.version = versions[1]!.label; content.order.push('C'); });
  assert.throws(() => openGame(folder), /scaletta.*«C»/);
  trial((content) => { for (const level of content.levels) level.version = versions[1]!.label; content.levels[1].tilt = 36; });
  assert.throws(() => openGame(folder), /inclinazione/, 'i gradi al posto dei radianti');
});

test('un file fuori dalla cartella del gioco non si apre', () => {
  const folder = copy();
  change(folder, 'dreamforge.json', (manifest) => { manifest.versions = '../../../etc/passwd'; });
  assert.throws(() => openGame(folder), /fuori dalla cartella/);
});

test('la pagina ha il titolo del gioco, e il motore non contiene niente del gioco', async () => {
  const folder = copy();
  change(folder, 'dreamforge.json', (manifest) => { manifest.title = 'Prova <b>&</b> "virgolette"'; });
  const out = join(folder, 'dist');
  await buildGame(folder, out);
  const [page, engine, data] = ['index.html', 'engine.js', 'game.js'].map((file) => readFileSync(join(out, file), 'utf8')) as [string, string, string];
  assert.match(page, /<title>Prova &lt;b&gt;&amp;&lt;\/b&gt; &quot;virgolette&quot;<\/title>/);
  // Niente `match` sul motore: se fallisse, stamperebbe quattro megabyte.
  assert.ok(data.includes('level_demo_0'));
  assert.ok(!engine.includes('level_demo_0') && !engine.includes('Gioco dimostrativo'));
});

test('la musica dichiarata dal gioco finisce nella pagina; se il file manca, la costruzione si ferma', () => {
  assert.equal(openGame(DEMO).music, null);
  const folder = copy();
  change(folder, 'dreamforge.json', (manifest) => { manifest.music = 'music/theme.mp3'; });
  assert.throws(() => openGame(folder), /theme\.mp3/);
  mkdirSync(join(folder, 'music'));
  writeFileSync(join(folder, 'music', 'theme.mp3'), 'suono');
  assert.equal(Buffer.from(openGame(folder).music!, 'base64').toString(), 'suono');
});
