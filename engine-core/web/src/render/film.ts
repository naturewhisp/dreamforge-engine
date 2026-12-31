/**
 * Filma una partita con la grafica e i suoni veri del gioco (ADR-022).
 *
 * Il risultato è una striscia: i fotogrammi degli istanti che contano, ognuno con secondo ed evento, e
 * l'audio. Un modello che accetta video ne guarda uno al secondo, e un salto dura meno: scegliere gli
 * istanti è l'unico modo per farglielo vedere. La partita arriva come comandi, quindi si rifà uguale.
 */
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { levelHash } from '../game/level_delta.ts';
import { GameSimulation, RULES_VERSION, TICK_RATE, type GameEvent, type Input } from '../game/simulation.ts';
import type { Level } from '../game/types.ts';
import { launchBrowser } from './renderer.ts';

/** Multipli di 48, i quadretti in cui Gemma 4 12B divide le immagini: nessun ritaglio. */
const SIZE: [number, number] = [960, 528];
/** Frequenza dell'audio che i modelli si aspettano. */
const SOUND_RATE = 16_000;
/** Dopo l'arrivo si continua, perché anche il finale si giudica. */
const AFTER_S = [1, 3];
const TAIL_S = 3.5;

export interface FilmRequest {
  level: Level;
  tape: Input[];
  directory: string;
  size?: [width: number, height: number];
  fps?: number;
  /** Salva anche il filmato intero. Serve `ffmpeg`; se manca, `video` resta `null`. */
  video?: boolean;
  /** Chi gioca, scritto in alto. Se manca è il giocatore simulato. */
  player?: string;
}

export type FilmEvent = 'start' | Exclude<GameEvent, 'land'> | 'after' | 'end';
export interface FilmFrame { file: string; at_s: number; events: FilmEvent[] }
export interface Film {
  schema_version: '0.1';
  level_id: string;
  level_hash: string;
  rules_version: string;
  fps: number;
  duration_s: number;
  outcome: { status: 'completed' | 'abandoned'; ticks: number; deaths: number; collected: string[] };
  frames: FilmFrame[];
  sound: { file: string; rate: number };
  video: string | null;
}

/** Ciò che la pagina riceve prima di partire e ciò che offre a chi filma. Il suo lato è in `app/film.ts`. */
export interface FilmSettings { seconds: number; rate: number; game: unknown }
export interface FilmStep { mode: string; tick: number; events: { tick: number; event: GameEvent }[] }
export interface FilmClock { step(at: number): FilmStep; sound(length: number): Promise<string> }

const app = (file: string): string => fileURLToPath(new URL(`../../app/${file}`, import.meta.url));

async function bundle(file: string, format: 'esm' | 'iife'): Promise<string> {
  const { outputFiles } = await build({ entryPoints: [app(file)], bundle: true, write: false, format, target: 'es2022', legalComments: 'none' });
  return outputFiles[0]!.text;
}

/** Com'è andata, secondo la simulazione: la pagina mostra, non decide. */
function outcomeOf(level: Level, tape: Input[]): Film['outcome'] {
  const sim = new GameSimulation(level);
  for (const input of tape) sim.step(input);
  const { status, tick, deaths, collected } = sim.state;
  sim.dispose();
  return { status: status === 'completed' ? 'completed' : 'abandoned', ticks: tick, deaths, collected: [...collected] };
}

export async function filmPlay({ level, tape, directory, size = SIZE, video = false, fps = video ? 30 : 15, player }: FilmRequest): Promise<Film> {
  mkdirSync(directory, { recursive: true });
  const outcome = outcomeOf(level, tape);
  const end = outcome.ticks / TICK_RATE;
  const duration = Math.ceil((end + (outcome.status === 'completed' ? TAIL_S : 0.5)) * fps) / fps;
  const shown = { tape: tape.map(({ x, z, jump }) => [x, z, Number(jump), 1]), duration_s: end, collected: outcome.collected.length };
  const settings: FilmSettings = { seconds: duration + 1, rate: SOUND_RATE, game: { title: level.level_id, lead: '', trial: null, music: null, versions: [{ label: level.level_id, iteration: 0, total: 0, aspects: {}, level_hash: levelHash(level), level, ...shown, tour: shown }] } };
  const [engine, clock] = await Promise.all([bundle('main.ts', 'esm'), bundle('film.ts', 'iife')]);

  const browser = await launchBrowser();
  let encoder: ChildProcess | null = null;
  try {
    const page = await browser.newPage({ viewport: { width: size[0], height: size[1] }, deviceScaleFactor: 1 });
    const problems: string[] = [];
    page.on('pageerror', ({ message }) => problems.push(message));
    await page.route('**/*', (route) => {
      const { host, pathname } = new URL(route.request().url());
      if (host !== 'game.local') return route.abort();
      // I dati del gioco li mette chi filma, prima della pagina.
      if (pathname === '/game.js') return route.fulfill({ contentType: 'text/javascript', body: '' });
      return pathname === '/engine.js' ? route.fulfill({ contentType: 'text/javascript', body: engine }) : route.fulfill({ contentType: 'text/html', body: readFileSync(app('index.html')) });
    });
    await page.addInitScript({ content: `globalThis.filmSettings = ${JSON.stringify(settings)};\n${clock}` });
    await page.goto('http://game.local/');
    await page.click('#watch:enabled', { trial: true });
    if (player) await page.locator('#ghost').evaluate((label, text) => { label.textContent = text; }, player);
    await page.click('#sound');
    const step = (at: number): Promise<FilmStep> => page.evaluate((seconds) => (globalThis as unknown as { film: FilmClock }).film.step(seconds), at);
    // La pagina deve partire da zero: senza questo passo il primo fotogramma sarebbe già avanti.
    await step(0);
    await page.click('#watch');
    const picture = (): Promise<Buffer> => page.screenshot({ type: 'jpeg', quality: 90 });

    encoder = video ? startEncoder(join(directory, 'picture.mp4'), fps) : null;
    const frames: FilmFrame[] = [];
    const after = AFTER_S.map((seconds) => end + seconds);
    let seen = 0;
    const total = Math.round(duration * fps);
    for (let index = 0; index <= total; index++) {
      const at = index / fps;
      const { events: all } = await step(at);
      const events: FilmEvent[] = index === 0 ? ['start'] : all.slice(seen).flatMap(({ event }) => (event === 'land' ? [] : [event]));
      seen = all.length;
      if (outcome.status === 'completed' && after.length > 0 && at >= after[0]!) { events.push('after'); after.shift(); }
      if (outcome.status === 'abandoned' && index === total) events.push('end');
      const image = encoder || events.length > 0 ? await picture() : null;
      if (encoder && !encoder.stdin!.write(image)) await new Promise((resolve) => encoder!.stdin!.once('drain', resolve));
      if (events.length > 0) {
        const file = `${String(frames.length).padStart(3, '0')}_${at.toFixed(2)}s_${events.join('-')}.jpg`;
        writeFileSync(join(directory, file), image!);
        frames.push({ file, at_s: Math.round(at * 1000) / 1000, events });
      }
    }
    if (problems.length > 0) throw new Error(`errori nella pagina del gioco: ${problems.join('; ')}`);
    const sound = Buffer.from(await page.evaluate((length) => (globalThis as unknown as { film: FilmClock }).film.sound(length), duration), 'base64');
    writeFileSync(join(directory, 'sound.wav'), wav(sound));

    const film: Film = {
      schema_version: '0.1', level_id: level.level_id, level_hash: levelHash(level), rules_version: RULES_VERSION, fps, duration_s: duration, outcome, frames,
      sound: { file: 'sound.wav', rate: SOUND_RATE }, video: encoder ? await finishVideo(encoder, directory) : null,
    };
    writeFileSync(join(directory, 'film.json'), `${JSON.stringify(film, null, 1)}\n`);
    return film;
  } finally {
    encoder?.kill();
    await browser.close();
  }
}

function wav(samples: Buffer): Buffer {
  const header = Buffer.alloc(44);
  header.write('RIFF', 0, 'latin1');
  header.writeUInt32LE(36 + samples.length, 4);
  header.write('WAVEfmt ', 8, 'latin1');
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(SOUND_RATE, 24);
  header.writeUInt32LE(SOUND_RATE * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36, 'latin1');
  header.writeUInt32LE(samples.length, 40);
  return Buffer.concat([header, samples]);
}

function startEncoder(file: string, fps: number): ChildProcess | null {
  if (spawnSync('ffmpeg', ['-version']).status !== 0) return null;
  const child = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-crf', '20', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', file], { stdio: ['pipe', 'ignore', 'inherit'] });
  child.stdin!.on('error', () => {});
  return child;
}

async function finishVideo(encoder: ChildProcess, directory: string): Promise<string> {
  const code = await new Promise((resolve) => { encoder.once('close', resolve); encoder.stdin!.end(); });
  if (code !== 0) throw new Error(`ffmpeg si è fermato con codice ${code}`);
  const { status, stderr } = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', join(directory, 'picture.mp4'), '-i', join(directory, 'sound.wav'), '-c:v', 'copy', '-c:a', 'aac', '-movflags', '+faststart', join(directory, 'play.mp4')], { encoding: 'utf8' });
  if (status !== 0) throw new Error(`ffmpeg non ha unito l'audio: ${stderr}`);
  rmSync(join(directory, 'picture.mp4'));
  return 'play.mp4';
}
