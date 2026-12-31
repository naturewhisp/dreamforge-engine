import { GazeLog } from '../src/game/gaze_log.ts';
import { JumpLog, type JumpEntry } from '../src/game/jump_log.ts';
import { PlayRecorder, type PlayRecord } from '../src/game/play_record.ts';
import { GameSimulation, TICK_RATE, type GameEvent, type GameState, type Input } from '../src/game/simulation.ts';
import type { Level } from '../src/game/types.ts';
import { openArchive, type SavePlay } from './archive.ts';
import { createControls } from './controls.ts';
import { Sound } from './sound.ts';
import { TILT, View } from './view.ts';

type Tape = [x: number, z: number, jump: number, ticks: number][];
interface Version {
  label: string; iteration: number; total: number; aspects: Record<string, number>; level_hash: string; level: Level;
  /** La strada più breve, che ignora le monete. */
  tape: Tape; duration_s: number;
  /** Il giro completo, con le monete: è la partita che si guarda. */
  tour: { tape: Tape; duration_s: number; collected: number };
}
/**
 * Prova alla cieca (ADR-024): livelli in ordine sparso, senza voti e senza il simulato che mostra la strada. Con `order`
 * è una scaletta: la pagina dice che cosa giocare e conta le partite, così chi gioca non deve ricordarsi niente.
 */
interface Trial { trial_id: string; open: boolean; lead?: string; order?: string[]; levels: (Pick<Version, 'label' | 'level_hash' | 'level'> & { tilt?: number })[] }
/** Il motore non contiene giochi: questo arriva da fuori, in `game.js` o da chi filma (ADR-030). */
export interface PageGame { title: string; lead: string; versions: Version[]; trial: Trial | null; music: string | null }
const { dreamforgeGame: GAME } = globalThis as unknown as { dreamforgeGame: PageGame };
const VERSIONS = GAME.versions;
const TRIAL = GAME.trial?.open ? GAME.trial : null;
const ASPECTS: [string, string][] = [['difficulty', 'Difficoltà'], ['variety', 'Varietà'], ['pacing', 'Ritmo'], ['exploration', 'Deviazioni'], ['readability', 'Leggibilità']];

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
/** Quanto dura la festa prima del pannello, in secondi. */
const PARTY = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0.8 : 4;
const number = (value: number, digits = 1) => value.toFixed(digits).replace('.', ',');
const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;
/** Da dove si è caduti, con parole che chi gioca riconosce. */
const place = (id: string): string => {
  const [kind, index] = id.split('_') as [string, string];
  return Number(index) === 0 ? 'dalla partenza' : `${kind === 'ledge' ? 'dalla terrazza' : 'dal tetto'} ${Number(index)}`;
};

/** La scaletta di una prova. Il punto a cui si è arrivati resta nel browser: chi ricarica la pagina riprende da lì. */
class Turns {
  done: number;
  private readonly key: string;
  private readonly order: string[];

  static of(trial: Trial | null): Turns | null {
    return trial?.order ? new Turns(trial.trial_id, trial.order) : null;
  }
  private constructor(id: string, order: string[]) {
    [this.key, this.order, this.done] = [`dreamforge:${id}`, order, 0];
    // In alcune cornici il browser vieta di ricordare: si riparte da capo, e la partita dice comunque a che punto era.
    try { this.done = Math.min(Number(localStorage.getItem(this.key)) || 0, order.length); } catch { /* vedi sopra */ }
  }
  get total(): number { return this.order.length; }
  /** Il prossimo livello da giocare, o `null` se la prova è finita. */
  get next(): string | null { return this.order[this.done] ?? null; }
  advance(): void {
    this.done++;
    try { localStorage.setItem(this.key, String(this.done)); } catch { /* vedi sopra */ }
  }
}

function start(saved: { version?: number; blind?: boolean }): void {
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
  const sound = new Sound(GAME.music);
  /** Si apre sulla prova, se ce n'è una: chi vede prima i voti non risponde più alla cieca. */
  let blind = TRIAL !== null && (saved.blind ?? true);
  let selected = Math.min(saved.version ?? (blind ? 0 : VERSIONS.length - 1), (blind ? TRIAL!.levels : VERSIONS).length - 1);
  const turns = Turns.of(TRIAL);
  /** Si sta seguendo la scaletta: il livello lo sceglie lei. */
  const guided = () => blind && turns !== null && turns.next !== null;
  const current = () => (blind ? TRIAL!.levels : VERSIONS)[selected]!;
  let sim: GameSimulation;
  let before: GameState;
  /** Che cosa è successo in questa partita, e quando. */
  let happened: { tick: number; event: GameEvent }[] = [];
  /** Comandi del giocatore simulato, quando gioca lui. */
  let tape: Input[] | null = null;
  /** Registra la partita di una persona. */
  let recorder: PlayRecorder | null = null;
  let lastPlay: PlayRecord | null = null;
  /** Dove finiscono le partite, se la pagina ha un archivio. */
  let archive: SavePlay | null = null;
  /** I salti e le cadute della partita in corso. */
  let log = new JumpLog();
  let gaze = new GazeLog(TILT);
  /** Una riga per ogni partita della prova alla cieca. */
  const recap: string[] = [];
  let mode: 'menu' | 'playing' | 'party' = 'menu';
  let party = 0;
  let lastDrag = -10;

  const load = () => {
    if (guided()) selected = TRIAL!.levels.findIndex(({ label }) => label === turns!.next);
    sim?.dispose();
    sim = new GameSimulation(current().level);
    before = sim.save();
    view.tilt = (blind ? TRIAL!.levels[selected]!.tilt : undefined) ?? TILT;
    view.load(sim.level);
  };

  const showVersion = () => {
    $('aspects').hidden = $('watch').hidden = blind;
    $('versions').hidden = guided();
    $('swap').hidden = TRIAL === null;
    $('swap').textContent = blind ? 'Esci dalla prova e scegli una versione' : 'Torna alla prova';
    $('recap').hidden = recap.length === 0;
    $('recap').querySelector('textarea')!.value = recap.join('\n');
    $('versions').replaceChildren(...(blind ? TRIAL!.levels : VERSIONS).map((entry, index) => {
      const [button, big] = [document.createElement('button'), document.createElement('b')];
      button.textContent = blind ? 'Livello' : entry.label;
      big.textContent = blind ? entry.label : String(Math.round((entry as Version).total * 100));
      button.append(big);
      button.setAttribute('aria-pressed', String(index === selected));
      button.addEventListener('click', () => { selected = index; load(); showVersion(); });
      return button;
    }));
    if (blind) return;
    const version = VERSIONS[selected]!;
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

  const toll = (): string => {
    const { falls, spikes } = log.toll();
    return `${plural(falls, 'caduta', 'cadute')}${spikes > 0 ? `, ${spikes} sugli spuntoni` : ''}`;
  };

  /** Una partita in una riga: com'è finita, quanto è durata, da dove si è caduti. */
  const tell = ({ outcome }: PlayRecord): string => {
    const time = number(outcome.ticks / TICK_RATE);
    const falls = new Map<string, number>();
    for (const { from, end, jumped } of log.entries) {
      if (end !== 'vuoto' && end !== 'spuntoni') continue;
      const where = `${place(from)} ${end === 'vuoto' ? 'nel vuoto' : 'sugli spuntoni'}${jumped === false ? ' senza saltare' : ''}`;
      falls.set(where, (falls.get(where) ?? 0) + 1);
    }
    const spots = [...falls].sort(([, x], [, y]) => y - x).map(([where, count]) => `${count} ${where}`);
    // Il numero del tetto e i gradi di errore: è ciò che serve a tarare il giocatore simulato.
    const aims = log.entries.filter(({ degrees }) => degrees !== null).map(aimText);
    const coins = outcome.collected.length > 0 ? `, ${plural(outcome.collected.length, 'moneta', 'monete')}` : '';
    return `${current().label}: ${outcome.status === 'completed' ? `lanterna in ${time} s` : `lasciato dopo ${time} s`}${coins}, ${toll()}${spots.length > 0 ? `: ${spots.join(', ')}` : ''}${aims.length > 0 ? `\n  mira: ${aims.join(', ')}` : ''}`;
  };

  const aimText = ({ from, degrees, standing, end }: JumpEntry): string =>
    `${from.startsWith('ledge') ? 't' : ''}${Number(from.split('_')[1])} ${degrees! < 0 ? '' : '+'}${degrees}${standing ? ' da fermo' : ''}${end === 'arrivato' ? '' : ' caduto'}`;

  const store = async (record: PlayRecord, line: string, turn: number | null) => {
    if (!archive) return;
    const [label, seen] = [current().label, gaze.finish()];
    $('saved').textContent = 'Salvo la partita…';
    const screen = { width: innerWidth, height: innerHeight, touch: matchMedia('(pointer: coarse)').matches };
    const trial = turn === null ? {} : { trial: { trial_id: TRIAL!.trial_id, turn } };
    const done = await archive({ record, label, recap: line, saved_at: new Date().toISOString(), screen, gaze: seen, ...trial });
    if (record !== lastPlay) return;
    $('save').hidden = done;
    $('saved').textContent = done ? 'Partita salvata: non serve copiare niente.' : 'Non riesco a salvare la partita: copia il riepilogo qui sopra e mandalo a chi ti ha dato il gioco.';
  };

  const openMenu = (title: string, lead: string) => {
    if (recorder) {
      lastPlay = recorder.finish(`play_${Date.now().toString(36)}`, sim.state);
      recap.push(tell(lastPlay));
      const turn = guided() ? turns!.done + 1 : null;
      void store(lastPlay, recap.at(-1)!, turn);
      // Una partita lasciata a metà si rifà: la scaletta conta quelle finite.
      if (turn !== null && lastPlay.outcome.status === 'completed') turns!.advance();
    }
    $('save').hidden = !lastPlay;
    recorder = null;
    mode = 'menu';
    tape = null;
    $('title').textContent = title;
    $('lead').textContent = lead;
    $('hud').hidden = true;
    $('panel').hidden = false;
    showVersion();
  };

  const begin = (simulated: boolean) => {
    load();
    happened = [];
    log = new JumpLog();
    gaze = new GazeLog(view.tilt);
    tape = simulated ? VERSIONS[selected]!.tour.tape.flatMap(([x, z, jump, ticks]) => Array.from({ length: ticks }, () => ({ x, z, jump: jump === 1 }))) : null;
    recorder = simulated ? null : new PlayRecorder(current().level.level_id, current().level_hash);
    $('ghost').hidden = !simulated;
    $('panel').hidden = true;
    $('hud').hidden = false;
    (document.activeElement as HTMLElement | null)?.blur();
    mode = 'playing';
  };

  const finish = () => {
    const { tick, collected } = sim.state;
    const { collectible_ids } = sim.level.rules;
    const seconds = number(tick / TICK_RATE);
    const coins = `${plural(collected.length, 'moneta', 'monete')} su ${collectible_ids.length}`;
    if (blind) {
      const { label } = current();
      openMenu('Lanterna raggiunta', '');
      $('lead').textContent = `${label}: ${seconds} secondi, ${coins}, ${toll()}. ${!turns ? 'Provali tutti, poi confrontali.' : guided() ? `Poi: ${turnName()}.` : 'La prova è finita: grazie!'}`;
      return;
    }
    const { duration_s, tour } = VERSIONS[selected]!;
    if (tape) openMenu('Si può fare', `Il giocatore simulato arriva alla lanterna in ${seconds} secondi${collectible_ids.length > 0 ? `, con ${coins}` : ''} e senza cadere. Tocca a te.`);
    else openMenu('Lanterna raggiunta', `${seconds} secondi, ${coins}, ${toll()}. Il giocatore simulato ci mette ${number(duration_s)} secondi${tour.collected > 0 ? `, ${number(tour.duration_s)} con tutte le monete` : ''}.`);
  };

  const readInput = (): Input => {
    const { x, y } = controls.move();
    const [fx, fz] = [Math.cos(view.yaw), Math.sin(view.yaw)];
    return { x: fx * y - fz * x, z: fz * y + fx * x, jump: controls.jump() };
  };

  $('play').addEventListener('click', () => begin(false));
  $('watch').addEventListener('click', () => begin(true));
  $('menu').addEventListener('click', () => { openMenu(heading(), blind ? 'Scegli il livello e riparti.' : 'Scegli la versione e riparti.'); if (blind && turns) $('lead').textContent = lead(); load(); });
  $('swap').addEventListener('click', () => {
    blind = !blind;
    selected = blind ? 0 : VERSIONS.length - 1;
    load();
    introduce();
  });
  $('copy').addEventListener('click', async () => {
    const text = $('recap').querySelector('textarea')!;
    try {
      await navigator.clipboard.writeText(text.value);
    } catch {
      // In alcune cornici gli appunti sono vietati: resta la selezione, da copiare a mano.
      text.select();
      document.execCommand('copy');
    }
    $('copy').textContent = 'Copiato';
    setTimeout(() => { $('copy').textContent = 'Copia il riepilogo'; }, 1500);
  });
  $('save').addEventListener('click', () => {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([JSON.stringify(lastPlay)], { type: 'application/json' }));
    link.download = `${lastPlay!.record_id}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  });
  $('sound').addEventListener('click', () => { $('sound').setAttribute('aria-pressed', String(sound.toggle())); });
  document.addEventListener('visibilitychange', () => sound.hide(document.hidden));

  const turnName = () => `Partita ${turns!.done + 1} di ${turns!.total}: ${turns!.next}`;
  const heading = () => (!blind ? GAME.title : !turns ? 'Prova alla cieca' : guided() ? turnName() : 'Prova finita');
  const lead = () => (turns && !guided() ? 'Grazie! Da qui puoi giocare liberamente.' : TRIAL!.lead ?? 'Livelli in ordine sparso e senza voti. Giocali tutti, anche più volte, poi di’ quale ti è piaciuto di più.');
  const introduce = () => {
    $('title').textContent = heading();
    $('lead').textContent = blind ? lead() : GAME.lead;
    showVersion();
  };
  load();
  introduce();
  void openArchive().then((opened) => {
    archive = opened;
    $('notice').hidden = !opened;
  });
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
        log.observe(sim, before);
        gaze.see(sim.state.tick, view.yaw, view.height);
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
      const { tick, collected } = sim.state;
      $('time').textContent = `${number(tick / TICK_RATE)} s`;
      $('coins').textContent = `${collected.length}/${sim.level.rules.collectible_ids.length} monete`;
      $('falls').textContent = toll();
    } else if (mode === 'party') {
      party -= dt;
      if (party <= 0) finish();
    }
    if (mode !== 'playing') view.yaw += dt * (mode === 'party' ? 0.4 : 0.12);
    const drag = controls.takeDrag();
    if (mode === 'playing' && (drag.x !== 0 || drag.y !== 0)) {
      // Se la prova confronta due inclinazioni, l'inclinazione non si tocca: girarsi resta libero.
      view.turn(drag.x, guided() ? 0 : drag.y);
      lastDrag = now / 1000;
    }
    view.render(sim, mode === 'playing' ? before : sim.state, Math.min(1, pending * TICK_RATE), now / 1000, dt, mode === 'playing' && now / 1000 - lastDrag > 1.2);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);

  const hot = (globalThis as { claude?: { hot?: { snapshot?: (save: () => unknown) => void } } }).claude?.hot;
  hot?.snapshot?.(() => ({ version: selected, blind }));
  Object.assign(globalThis, { dreamforge: { state: () => sim.state, mode: () => mode, music: () => sound.music, film: () => ({ mode, tick: sim.state.tick, events: happened }) } });
}

const hot = (globalThis as { claude?: { hot?: { ready?: (run: (data: unknown) => void) => void; data?: unknown } } }).claude?.hot;
if (hot?.ready) hot.ready((data) => start((data as { version?: number; blind?: boolean }) ?? {}));
else start((hot?.data as { version?: number; blind?: boolean }) ?? {});
