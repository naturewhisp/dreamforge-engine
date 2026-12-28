/**
 * Fa girare la pagina del gioco un fotogramma alla volta, per filmarla. Entra prima della pagina e
 * sostituisce orologio e audio: il gioco non se ne accorge, e i suoni li produce il suo stesso codice.
 */
import type { FilmClock, FilmSettings, FilmStep } from '../src/render/film.ts';

const { seconds, rate, versions } = (globalThis as unknown as { filmSettings: FilmSettings }).filmSettings;
/** L'audio si accende un secondo prima dell'inizio: il suono di conferma resta fuori dal nastro. */
const LEAD_IN = 1;
let clock = -LEAD_IN;
let waiting: FrameRequestCallback[] = [];

performance.now = () => clock * 1000;
window.requestAnimationFrame = (run) => waiting.push(run);
let state = 7;
Math.random = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 2 ** 32;

const tape = new OfflineAudioContext(1, Math.ceil((seconds + LEAD_IN) * rate), rate);
Object.defineProperty(tape, 'currentTime', { get: () => clock + LEAD_IN });
Object.assign(tape, { resume: () => Promise.resolve() });
Object.assign(globalThis, { AudioContext: function () { return tape; }, dreamforgeVersions: versions });

const film: FilmClock = {
  step(at) {
    clock = at;
    const run = waiting;
    waiting = [];
    for (const one of run) one(clock * 1000);
    return (globalThis as unknown as { dreamforge: { film(): FilmStep } }).dreamforge.film();
  },
  async sound(length) {
    const all = (await tape.startRendering()).getChannelData(0).subarray(LEAD_IN * rate, Math.round((LEAD_IN + length) * rate));
    const bytes = new Uint8Array(Int16Array.from(all, (value) => Math.max(-1, Math.min(1, value)) * 32767).buffer);
    let text = '';
    for (let at = 0; at < bytes.length; at += 0x8000) text += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
    return btoa(text);
  },
};
Object.assign(globalThis, { film });
