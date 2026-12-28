/** Il registratore: ciò che finisce nella striscia e nell'audio deve essere ciò che è successo in partita. */
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { levelHash } from '../src/game/level_delta.ts';
import { tour } from '../src/game/playtest.ts';
import { GameSimulation, IDLE, TICK_RATE, type Input } from '../src/game/simulation.ts';
import type { Level } from '../src/game/types.ts';
import { filmPlay } from '../src/render/index.ts';
import { block, exampleLevel, levelWith } from './game/helpers.ts';

const folder = mkdtempSync(join(tmpdir(), 'film-'));
after(() => rmSync(folder, { recursive: true, force: true }));
const SMALL = { size: [320, 192] as [number, number], fps: 12 };

/** Gli eventi veri, ricavati rigiocando i comandi senza grafica. */
function happened(level: Level, tape: Input[]) {
  const sim = new GameSimulation(level);
  const events = tape.flatMap((input) => { sim.step(input); return sim.events.filter((event) => event !== 'land').map((event) => ({ event, at: sim.state.tick / TICK_RATE })); });
  sim.dispose();
  return events;
}
const samples = (file: string) => { const wav = readFileSync(file); assert.equal(wav.toString('latin1', 0, 4) + wav.toString('latin1', 8, 12), 'RIFFWAVE'); return new Int16Array(wav.buffer.slice(wav.byteOffset + 44, wav.byteOffset + wav.length)); };
const loudest = (sound: Int16Array, rate: number, from: number, to: number) => sound.subarray(Math.round(from * rate), Math.round(to * rate)).reduce((top, value) => Math.max(top, Math.abs(value)), 0);

test('la striscia contiene partenza, salti, monete, arrivo e festa, ognuno al suo secondo', async () => {
  const level = levelWith([block('platform_00', [0, -0.5, 0], [4, 1, 4]), block('platform_01', [6, -0.5, 0], [4, 1, 4])], { goalAt: [7, 0], coins: [[5, 0.8, 0]] });
  const { tape } = tour(level)!;
  const film = await filmPlay({ level, tape, directory: join(folder, 'coin'), ...SMALL });
  const expected = happened(level, tape);
  assert.ok(expected.some(({ event }) => event === 'collect'));
  assert.deepEqual(film.frames.flatMap(({ events }) => events), ['start', ...expected.map(({ event }) => event), 'after', 'after']);
  for (const { event, at } of expected) {
    const frame = film.frames.find(({ events, at_s }) => events.includes(event) && at_s >= at - 1e-6)!;
    assert.ok(frame.at_s - at < 2 / SMALL.fps, `${event}: successo a ${at}, fotografato a ${frame.at_s}`);
  }
  assert.deepEqual([film.level_hash, film.outcome], [levelHash(level), { status: 'completed', ticks: tape.length, deaths: 0, collected: ['coin_0'] }]);
  const pictures = film.frames.map(({ file }) => readFileSync(join(folder, 'coin', file)));
  for (const picture of pictures) assert.equal(picture.readUInt16BE(0), 0xffd8);
  assert.equal(new Set(pictures.map(String)).size, pictures.length, 'ogni fotogramma è diverso');
  assert.deepEqual(JSON.parse(readFileSync(join(folder, 'coin', 'film.json'), 'utf8')), film);

  const { file, rate } = film.sound;
  const sound = samples(join(folder, 'coin', file));
  assert.ok(Math.abs(sound.length / rate - film.duration_s) < 0.01);
  const jump = expected.find(({ event }) => event === 'jump')!.at;
  assert.equal(loudest(sound, rate, 0, jump - 0.1), 0, 'prima del salto c’è silenzio');
  assert.ok(loudest(sound, rate, jump, jump + 0.15) > 1000, 'il salto si sente');
  const arrival = expected.at(-1)!.at;
  assert.ok(loudest(sound, rate, arrival + 0.4, arrival + 0.8) > 1000, 'l’arrivo si sente');
});

test('si può filmare anche una partita andata male', async () => {
  const level = exampleLevel();
  const tape: Input[] = [...Array(10).fill(IDLE), ...Array(150).fill({ x: 0, z: 1, jump: false })];
  const film = await filmPlay({ level, tape, directory: join(folder, 'fall'), ...SMALL });
  assert.equal(film.outcome.status, 'abandoned');
  assert.ok(film.outcome.deaths > 0 && film.frames.some(({ events }) => events.includes('death')));
  assert.deepEqual(film.frames.at(-1)!.events, ['end']);
});

test('il filmato intero, se richiesto, ha immagini e audio', async (context) => {
  const level = exampleLevel();
  const { tape } = tour(level)!;
  const film = await filmPlay({ level, tape: tape.slice(0, 60), directory: join(folder, 'video'), ...SMALL, video: true });
  if (!film.video) return context.skip('ffmpeg non installato');
  assert.ok(statSync(join(folder, 'video', film.video)).size > 5000);
});
