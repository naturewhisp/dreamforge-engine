/**
 * Apre la cartella di un gioco. DreamForge è il generatore, il gioco è un prodotto: sta nel proprio
 * repository, con concept, design, livelli, prove e lezioni (ADR-030). Qui si controlla che ciò che
 * mostra sia ciò che è stato misurato, e se ne costruisce la pagina.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkLevel, GameSimulation, levelHash, RULES_VERSION, TICK_RATE, type Level } from '@dreamforge/engine-web';
import { build } from 'esbuild';

type Tape = [x: number, z: number, jump: number, ticks: number][];
export interface Version { label: string; iteration: number; total: number; aspects: Record<string, number>; level_hash: string; level: Level; tape: Tape; duration_s: number; tour: { tape: Tape; duration_s: number; collected: number } }
/** `order` è la scaletta, partita per partita. `tilt` è l'inclinazione della telecamera, in radianti sopra l'orizzonte. */
export interface Trial { trial_id: string; open: boolean; lead?: string; order?: string[]; levels: { label: string; level_hash: string; level: Level; tilt?: number }[] }
export interface Game { game_id: string; title: string; lead: string; description: string; rules_version: string; versions: Version[]; trial: Trial | null; music: string | null }

const app = (file: string): string => fileURLToPath(new URL(`../engine-core/web/app/${file}`, import.meta.url));

export function openGame(folder: string): Game {
  const load = (file: string): Buffer => {
    const path = relative(resolve(folder), resolve(folder, file));
    if (path.startsWith('..') || isAbsolute(path)) throw new Error(`${file} è fuori dalla cartella del gioco`);
    return readFileSync(join(folder, path));
  };
  const read = (file: string): any => JSON.parse(load(file).toString('utf8'));
  const manifest = read('dreamforge.json');
  if (manifest.rules_version !== RULES_VERSION) throw new Error(`il gioco è stato misurato con le regole ${manifest.rules_version}, il motore usa le ${RULES_VERSION}: va rimisurato`);
  const game: Game = { ...manifest, versions: read(manifest.versions), trial: manifest.trial ? read(manifest.trial) : null, music: manifest.music ? load(manifest.music).toString('base64') : null };
  // Una prova può usare un livello già misurato: basta il nome della versione, senza copiarlo.
  for (const entry of (game.trial?.levels ?? []) as (Trial['levels'][number] & { version?: string })[]) {
    if (entry.version === undefined) continue;
    const known = game.versions.find(({ label }) => label === entry.version);
    if (!known) throw new Error(`${entry.label}: la versione «${entry.version}» non c'è`);
    Object.assign(entry, { level: known.level, level_hash: known.level_hash });
    delete entry.version;
  }
  for (const { label, level, level_hash } of [...game.versions, ...(game.trial?.levels ?? [])]) {
    const [error] = checkLevel(level);
    if (error) throw new Error(`${label}: ${error.path} ${error.message}`);
    if (levelHash(level) !== level_hash) throw new Error(`${label}: l'impronta non corrisponde, il livello è cambiato dopo la misura`);
  }
  for (const label of game.trial?.order ?? []) if (!game.trial!.levels.some((entry) => entry.label === label)) throw new Error(`la scaletta della prova nomina «${label}», che non c'è`);
  for (const { label, tilt = 0.5 } of game.trial?.levels ?? []) if (!(tilt > 0 && tilt < 1.4)) throw new Error(`${label}: inclinazione della telecamera fuori scala`);
  for (const { label, level, tape, duration_s, tour } of game.versions) {
    for (const [name, inputs, seconds, coins] of [['la strada breve', tape, duration_s, null], ['il giro completo', tour.tape, tour.duration_s, tour.collected]] as const) {
      const sim = new GameSimulation(level);
      for (const [x, z, jump, ticks] of inputs) for (let tick = 0; tick < ticks; tick++) sim.step({ x, z, jump: jump === 1 });
      const { status, deaths, tick, collected } = sim.state;
      sim.dispose();
      if (status !== 'completed' || deaths > 0) throw new Error(`${label}: ${name} non arriva al traguardo senza cadere`);
      if (tick / TICK_RATE !== seconds || (coins !== null && collected.length !== coins)) throw new Error(`${label}: ${name} non dà il risultato dichiarato`);
    }
  }
  return game;
}

const escape = (text: string): string => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** Il testo del gioco dentro un file di codice: `<` non può chiudere lo script, i separatori di riga non lo spezzano. */
const script = (value: unknown): string => JSON.stringify(value).replace(/[<\u2028\u2029]/g, (char) => `\\u${char.charCodeAt(0).toString(16).padStart(4, '0')}`);

/** Tre file: la pagina, il motore uguale per tutti i giochi, i dati di questo gioco. */
export async function buildGame(folder: string, out: string): Promise<Game> {
  const game = openGame(folder);
  mkdirSync(out, { recursive: true });
  await build({ entryPoints: [app('main.ts')], outfile: join(out, 'engine.js'), bundle: true, minify: true, format: 'esm', target: 'es2022', legalComments: 'none' });
  writeFileSync(join(out, 'game.js'), `globalThis.dreamforgeGame = ${script(game)};\n`);
  writeFileSync(join(out, 'index.html'), readFileSync(app('index.html'), 'utf8').replace('<title>DreamForge</title>', () => `<title>${escape(game.title)}</title>\n<meta name="claude:search" content="${escape(game.description)}">`));
  return game;
}
