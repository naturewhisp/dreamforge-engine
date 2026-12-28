import versions from '../../../examples/games/rooftops/versions.json' with { type: 'json' };
import { PlayRecorder, type PlayRecord } from '../src/game/play_record.ts';
import { GameSimulation, TICK_RATE, type GameEvent, type GameState, type Input } from '../src/game/simulation.ts';
import type { Level } from '../src/game/types.ts';
import { createControls } from './controls.ts';
import { Sound } from './sound.ts';
import { View } from './view.ts';

type Tape = [x: number, z: number, jump: number, ticks: number][];
interface Version {
  label: string; iteration: number; total: number; aspects: Record<string, number>; level_hash: string; level: Level;
  /** La strada più breve, che ignora le monete. */
  tape: Tape; duration_s: number;
  /** Il giro completo, con le monete: è la partita che si guarda. */
  tour: { tape: Tape; duration_s: number; collected: number };
}
/** Chi filma può far girare la pagina su un livello qualunque, al posto di quelli pubblicati. */
const VERSIONS = ((globalThis as { dreamforgeVersions?: unknown }).dreamforgeVersions ?? versions) as Version[];
const ASPECTS: [string, string][] = [['difficulty', 'Difficoltà'], ['variety', 'Varietà'], ['pacing', 'Ritmo'], ['exploration', 'Deviazioni'], ['readability', 'Leggibilità']];

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
/** Quanto dura la festa prima del pannello, in secondi. */
const PARTY = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0.8 : 4;
const number = (value: number, digits = 1) => value.toFixed(digits).replace('.', ',');

function start(saved: { version?: number }): void {
  const canvas = $<HTMLCanvasElement>('view');
  let view: View;
  try {
    view = new View(canvas);
  } catch {
    $('lead').textContent = 'Questo browser non riesce a mostrare la grafica 3D. Prova ad aprire la pagina in Chrome o Safari aggiornati.';
    $('play').textContent = 'Non disponibile';
    return;
  }
  const controls = createControls(canvas, $('stick'), $('jump'));
  const sound = new Sound();
  let selected = Math.min(saved.version ?? VERSIONS.length - 1, VERSIONS.length - 1);
  let sim: GameSimulation;
  let before: GameState;
  /** Che cosa è successo in questa partita, e quando. */
  let happened: { tick: number; event: GameEvent }[] = [];
  /** Comandi del giocatore simulato, quando gioca lui. */
  let tape: Input[] | null = null;
  /** Registra la partita di una persona. Resta in memoria finché non decide di salvarla. */
  let recorder: PlayRecorder | null = null;
  let lastPlay: PlayRecord | null = null;
  let mode: 'menu' | 'playing' | 'party' = 'menu';
  let party = 0;
  let lastDrag = -10;

  const load = () => {
    sim?.dispose();
    sim = new GameSimulation(VERSIONS[selected]!.level);
    before = sim.save();
    view.load(sim.level);
  };

  const showVersion = () => {
    const version = VERSIONS[selected]!;
    $('versions').replaceChildren(...VERSIONS.map(({ label, total }, index) => {
      const [button, score] = [document.createElement('button'), document.createElement('b')];
      button.textContent = label;
      score.textContent = String(Math.round(total * 100));
      button.append(score);
      button.setAttribute('aria-pressed', String(index === selected));
      button.addEventListener('click', () => { selected = index; load(); showVersion(); });
      return button;
    }));
    const rows = $('aspects').children.length > 0 ? [...$('aspects').children] : ASPECTS.map(([, name]) => {
      const row = document.createElement('li');
      const [label, bar, value] = [document.createElement('span'), document.createElement('span'), document.createElement('em')];
      label.textContent = name;
      bar.className = 'bar';
      bar.append(document.createElement('i'));
      row.append(label, bar, value);
      $('aspects').append(row);
      return row;
    });
    ASPECTS.forEach(([key], index) => {
      const score = Math.round((version.aspects[key] ?? 0) * 100);
      rows[index]!.querySelector<HTMLElement>('i')!.style.width = `${score}%`;
      rows[index]!.querySelector('em')!.textContent = String(score);
    });
  };

  const openMenu = (title: string, lead: string) => {
    if (recorder) lastPlay = recorder.finish(`play_${Date.now().toString(36)}`, sim.state);
    $('save').hidden = !lastPlay;
    recorder = null;
    mode = 'menu';
    tape = null;
    $('title').textContent = title;
    $('lead').textContent = lead;
    $('hud').hidden = true;
    $('panel').hidden = false;
  };

  const begin = (simulated: boolean) => {
    load();
    happened = [];
    tape = simulated ? VERSIONS[selected]!.tour.tape.flatMap(([x, z, jump, ticks]) => Array.from({ length: ticks }, () => ({ x, z, jump: jump === 1 }))) : null;
    recorder = simulated ? null : new PlayRecorder(VERSIONS[selected]!.level.level_id, VERSIONS[selected]!.level_hash);
    $('ghost').hidden = !simulated;
    $('panel').hidden = true;
    $('hud').hidden = false;
    (document.activeElement as HTMLElement | null)?.blur();
    mode = 'playing';
  };

  const finish = () => {
    const { tick, deaths, collected } = sim.state;
    const { collectible_ids } = sim.level.rules;
    const seconds = number(tick / TICK_RATE);
    const { duration_s, tour } = VERSIONS[selected]!;
    const coins = `${collected.length} ${collected.length === 1 ? 'moneta' : 'monete'} su ${collectible_ids.length}`;
    if (tape) openMenu('Si può fare', `Il giocatore simulato arriva alla lanterna in ${seconds} secondi${collectible_ids.length > 0 ? `, con ${coins}` : ''} e senza cadere. Tocca a te.`);
    else openMenu('Lanterna raggiunta', `${seconds} secondi, ${coins}, ${deaths} ${deaths === 1 ? 'caduta' : 'cadute'}. Il giocatore simulato ci mette ${number(duration_s)} secondi${tour.collected > 0 ? `, ${number(tour.duration_s)} con tutte le monete` : ''}.`);
  };

  const readInput = (): Input => {
    const { x, y } = controls.move();
    const [fx, fz] = [Math.cos(view.yaw), Math.sin(view.yaw)];
    return { x: fx * y - fz * x, z: fz * y + fx * x, jump: controls.jump() };
  };

  $('play').addEventListener('click', () => begin(false));
  $('watch').addEventListener('click', () => begin(true));
  $('menu').addEventListener('click', () => { openMenu('Tetti al tramonto', 'Scegli la versione e riparti.'); load(); });
  $('save').addEventListener('click', () => {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([JSON.stringify(lastPlay)], { type: 'application/json' }));
    link.download = `${lastPlay!.record_id}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  });
  $('sound').addEventListener('click', () => { $('sound').setAttribute('aria-pressed', String(sound.toggle())); });

  load();
  showVersion();
  $('play').textContent = 'Gioca';
  $<HTMLButtonElement>('play').disabled = $<HTMLButtonElement>('watch').disabled = false;

  let [previous, pending] = [performance.now(), 0];
  const frame = (now: number) => {
    const dt = Math.min(0.1, (now - previous) / 1000);
    previous = now;
    if (mode === 'playing') {
      pending += dt;
      while (pending >= 1 / TICK_RATE && mode === 'playing') {
        pending -= 1 / TICK_RATE;
        before = sim.save();
        sim.step(tape ? (tape[sim.state.tick] ?? { x: 0, z: 0, jump: false }) : recorder!.push(readInput()));
        for (const event of sim.events) {
          sound.play(event);
          happened.push({ tick: sim.state.tick, event });
          if (event === 'land' || event === 'collect' || event === 'death') view.burst(event);
          if (event === 'complete') {
            mode = 'party';
            party = PARTY;
            view.celebrate();
          }
        }
      }
      const { tick, deaths, collected } = sim.state;
      $('time').textContent = `${number(tick / TICK_RATE)} s`;
      $('coins').textContent = `${collected.length}/${sim.level.rules.collectible_ids.length} monete`;
      $('falls').textContent = `${deaths} ${deaths === 1 ? 'caduta' : 'cadute'}`;
    } else if (mode === 'party') {
      party -= dt;
      if (party <= 0) finish();
    }
    if (mode !== 'playing') view.yaw += dt * (mode === 'party' ? 0.4 : 0.12);
    const drag = controls.takeDrag();
    if (mode === 'playing' && (drag.x !== 0 || drag.y !== 0)) {
      view.turn(drag.x, drag.y);
      lastDrag = now / 1000;
    }
    view.render(sim, mode === 'playing' ? before : sim.state, Math.min(1, pending * TICK_RATE), now / 1000, dt, mode === 'playing' && now / 1000 - lastDrag > 1.2);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);

  const hot = (globalThis as { claude?: { hot?: { snapshot?: (save: () => unknown) => void } } }).claude?.hot;
  hot?.snapshot?.(() => ({ version: selected }));
  Object.assign(globalThis, { dreamforge: { state: () => sim.state, mode: () => mode, film: () => ({ mode, tick: sim.state.tick, events: happened }) } });
}

const hot = (globalThis as { claude?: { hot?: { ready?: (run: (data: unknown) => void) => void; data?: unknown } } }).claude?.hot;
if (hot?.ready) hot.ready((data) => start((data as { version?: number }) ?? {}));
else start((hot?.data as { version?: number }) ?? {});
