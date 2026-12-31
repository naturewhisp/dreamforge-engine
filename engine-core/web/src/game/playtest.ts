/**
 * Giocatore simulato.
 *
 * Risponde a tre domande. Il livello si può finire? La prova è una registrazione di comandi che,
 * rigiocata, arriva al traguardo. Ci si può bloccare? Da ogni superficie fissa raggiungibile deve
 * esistere una strada per il traguardo. Quanto è difficile ogni passaggio? Lo si ripete con errori
 * di tempo, di mira e di spinta simili a quelli di una persona, e si conta quante volte riesce.
 */
import { boundingBox } from '../geometry.ts';
import type { Entity, Vec3 } from '../types.ts';
import { GameSimulation, IDLE, PLAYER, TICK_RATE, type GameState, type Input } from './simulation.ts';
import type { Level } from './types.ts';

export type Mechanic = 'walk' | 'jump' | 'hazard' | 'mover';

export interface EdgeReport {
  from: string;
  to: string;
  mechanic: Mechanic;
  /** Vuoto orizzontale e dislivello tra le due superfici, in metri. */
  gap: number;
  rise: number;
  /** Direzione di marcia, sul piano orizzontale. */
  heading: [number, number];
  /** Quota di tentativi riusciti con errori umani, da 0 a 1. */
  success_rate: number;
  start_tick: number;
  ticks: number;
  /** Posizione dei piedi alla partenza. */
  start: Vec3;
}

export interface PlaytestReport {
  completable: boolean;
  reason?: string;
  path: string[];
  edges: EdgeReport[];
  /** Comandi che completano il livello, uno per passo. */
  tape: Input[];
  duration_s: number;
  reachable: string[];
  /** Superfici fisse raggiungibili da cui non si arriva più al traguardo. */
  dead_ends: string[];
  /** `reachable`: si prende e si torna con i piedi per terra, senza perdere una vita. */
  collectibles: { id: string; reachable: boolean; on_path: boolean }[];
  /** Passaggi, scritti «da a», che il giocatore non sapeva fare e che un altro gli ha mostrato. Manca se ha fatto tutto da solo. */
  shown?: string[];
}

export interface PlaytestOptions {
  seed?: number;
  trials?: number;
  /** Chi interpellare prima di dire che un livello non si può finire: i comandi di una partita senza cadute, o `null`. */
  show?: (level: Level) => Input[] | null;
}

/** Una partita da guardare: prende più monete possibile, arriva al traguardo e non cade mai. */
export interface Tour { tape: Input[]; duration_s: number; collected: string[] }

type Point = [x: number, z: number];

/** Oggetto con una faccia superiore su cui si può camminare. */
interface Surface {
  id: string;
  center: Vec3;
  half: Point;
  /** Punti sicuri su cui atterrare, relativi al centro. */
  landing: Point[];
  moving: boolean;
}

interface Obstacle { min: Vec3; max: Vec3 }

/** `trail`: non è una tecnica sua, è il passaggio visto fare da un altro, passo per passo. */
interface Technique { mode: 'jump' | 'walk'; takeoff: number; wait: number; trail?: Trail }
interface Trail { inputs: Input[]; feet: Vec3[] }

/** Imprecisioni di una persona. A zero il giocatore è perfetto. */
interface Error { takeoff: number; drift: number; push: number; wait: number }
const PERFECT: Error = { takeoff: 0, drift: 0, push: 1, wait: 0 };

const EDGE_INSET = 0.45;
/** Rende un punto coperto l'ultima scelta, senza escluderlo. */
const COVERED_COST = 1000;
const HAZARD_CLEARANCE = 0.55;
const HAZARD_REACTION = 1;
/** Dislivello che si supera camminando. */
const STEP_HEIGHT = 0.2;
/** Quanti passi avanti si guarda, rifacendo un passaggio visto fare. */
const AHEAD = 12;
const MAX_ATTEMPT_TICKS = 6 * TICK_RATE;
const MAX_GAP = 7;
const TAKEOFFS = [0.15, 0.45, 0.9];
/** Fin dove si va a cercare una moneta, e a che distanza da lei si prova a saltare. */
const COIN_REACH = 4;
const COIN_JUMPS = [0.3, 0.9, 1.8, 3, -1];

export function playtest(level: Level, { seed = 1, trials = 24, show }: PlaytestOptions = {}): PlaytestReport {
  const sim = new GameSimulation(level);
  try {
    return new Playtester(level, sim, seed, trials).run(show);
  } finally {
    sim.dispose();
  }
}

/**
 * La strada breve dimostra che il livello si può finire, ma ignora le deviazioni. Il giro completo
 * le mostra: tra quelli con più monete sceglie il più rapido. `null` se il livello non si può finire.
 */
export function tour(level: Level): Tour | null {
  const sim = new GameSimulation(level);
  try {
    return new Playtester(level, sim, 1, 0).tour();
  } finally {
    sim.dispose();
  }
}

interface Visit { surface: Surface; state: GameState; tape: Input[]; path: string[]; steps: Step[] }
interface Step { from: Surface; to: Surface; technique: Technique; before: GameState; ticks: number }

class Playtester {
  private readonly level: Level;
  private readonly sim: GameSimulation;
  private readonly trials: number;
  private readonly hazards: Obstacle[];
  private readonly surfaces: Map<string, Surface>;
  private readonly goal: Entity;
  private readonly goalSurface: string | undefined;
  private readonly start: GameState;
  private random: number;

  constructor(level: Level, sim: GameSimulation, seed: number, trials: number) {
    this.level = level;
    this.sim = sim;
    this.random = seed >>> 0;
    this.trials = trials;
    const { entities } = level.scene;
    const { goal_id, hazard_ids, collectible_ids, movers } = level.rules;
    const role = new Set([goal_id, ...hazard_ids, ...collectible_ids]);
    const moving = new Set(movers.map(({ entity_id }) => entity_id));
    this.goal = entities.find(({ id }) => id === goal_id)!;
    this.goalSurface = this.goal.support.type === 'none' ? undefined : this.goal.support.target_id;
    this.start = sim.save();
    this.hazards = entities.filter(({ id }) => hazard_ids.includes(id)).map(boundingBox);
    this.surfaces = new Map(entities.filter((entity) => !role.has(entity.id) && isWalkable(entity)).map((entity) => [entity.id, this.describe(entity, moving.has(entity.id))]));
  }

  run(show?: (level: Level) => Input[] | null): PlaytestReport {
    const visits = this.explore();
    const report = this.report(visits);
    const tape = report.completable ? null : show?.(this.level);
    if (!tape) return report;
    // Dell'altro si prende solo ciò che manca: un passaggio alla volta, poi si riprova a proseguire da soli.
    const { landings, finish } = this.follow(tape);
    for (const landing of landings) if (!visits.has(this.goalSurface ?? '')) this.explore([landing], visits);
    const second = this.report(visits);
    if (second.completable) return { ...second, shown: this.shown(visits.get(this.goalSurface!)!) };
    const last = landings.at(-1);
    if (last?.surface.id !== this.goalSurface) return report;
    visits.set(last!.surface.id, last!);
    const third = this.report(visits, finish);
    return third.completable ? { ...third, shown: this.shown(last!) } : report;
  }

  private shown({ steps }: Visit): string[] {
    return steps.filter(({ technique }) => technique.trail).map(({ from, to }) => `${from.id} ${to.id}`);
  }

  /** `finish`: come toccare il traguardo dall'ultima superficie, se già si sa. */
  private report(visits: Map<string, Visit>, finish: Input[] | null = null): PlaytestReport {
    const { goalSurface } = this;
    const last = goalSurface ? visits.get(goalSurface) : undefined;
    const reachable = [...visits.keys()].sort();
    const empty = { path: [], edges: [], tape: [], duration_s: 0, reachable, dead_ends: [] };
    if (!last) return { completable: false, reason: `${goalSurface ?? 'il traguardo'} non è raggiungibile; si arriva a: ${reachable.join(', ')}`, ...empty, collectibles: this.checkCollectibles(visits, new Set()) };

    this.sim.restore(last.state);
    if (finish) {
      for (const input of finish) this.sim.step(input);
      // Una dimostrazione vale solo se, rigiocata qui, tocca davvero il traguardo.
      if (this.sim.state.status !== 'completed') finish = null;
    } else finish = this.goToGoal(last.surface);
    if (!finish) return { completable: false, reason: `si arriva a ${goalSurface}, ma non a toccare il traguardo`, ...empty, collectibles: this.checkCollectibles(visits, new Set()) };
    const onPath = new Set(this.sim.state.collected);
    const tape = [...last.tape, ...finish];
    return {
      completable: true,
      path: last.path,
      edges: last.steps.map((step) => this.measure(step)),
      tape,
      duration_s: tape.length / TICK_RATE,
      reachable,
      dead_ends: this.findDeadEnds(visits, last.path),
      collectibles: this.checkCollectibles(visits, onPath),
    };
  }

  /** Rigioca la partita di un altro e ne ricava i passaggi. Quelli che si sanno fare restano come si sanno fare. */
  private follow(tape: Input[]): { landings: Visit[]; finish: Input[] } {
    const landings: Visit[] = [];
    this.sim.restore(this.start);
    let visit = null as Visit | null;
    let feet: Vec3[] = [];
    let from = 0;
    for (const [index, input] of tape.entries()) {
      this.sim.step(input);
      feet.push([...this.sim.feet]);
      const surface = this.sim.state.grounded && this.sim.state.ground ? this.surfaces.get(this.sim.state.ground) : undefined;
      if (!surface || surface === visit?.surface) continue;
      const state = this.sim.save();
      const inputs = tape.slice(from, index + 1);
      const steps: Step[] = [];
      if (visit) {
        const known = this.findTechnique(visit, surface)?.steps.at(-1)!.technique;
        this.sim.restore(state);
        const technique = known ?? { mode: inputs.some(({ jump }) => jump) ? 'jump' : 'walk', takeoff: 0, wait: 0, trail: { inputs, feet } };
        steps.push(...visit.steps, { from: visit.surface, to: surface, technique, before: visit.state, ticks: inputs.length });
      }
      visit = { surface, state, tape: tape.slice(0, index + 1), path: [...(visit?.path ?? []), surface.id], steps };
      landings.push(visit);
      [feet, from] = [[], index + 1];
    }
    return { landings, finish: tape.slice(from) };
  }

  // Esplorazione: dalla superficie raggiunta prima si provano tutte le vicine.

  private begin(): Visit | null {
    for (let tick = 0; tick < 10; tick++) this.sim.step(IDLE);
    const first = this.sim.state.ground ? this.surfaces.get(this.sim.state.ground) : undefined;
    return first ? { surface: first, state: this.sim.save(), tape: Array(10).fill(IDLE), path: [first.id], steps: [] } : null;
  }

  /** Come `explore`, ma essere in un posto con una moneta in più è un posto diverso. */
  tour(): Tour | null {
    const first = this.begin();
    if (!first) return null;
    const { goalSurface } = this;
    const total = this.level.rules.collectible_ids.length;
    const seen = new Set<string>();
    let best: Tour | null = null;
    const queue = [first];
    while (queue.length > 0) {
      queue.sort((a, b) => a.tape.length - b.tape.length);
      const visit = queue.shift()!;
      const { collected } = visit.state;
      const place = [visit.surface.id, ...[...collected].sort()].join(' ');
      if (seen.has(place)) continue;
      seen.add(place);
      if (visit.surface.id === goalSurface) {
        this.sim.restore(visit.state);
        const finish = this.goToGoal(visit.surface);
        const taken = [...this.sim.state.collected].sort();
        if (finish && (!best || taken.length > best.collected.length)) {
          const tape = [...visit.tape, ...finish];
          best = { tape, duration_s: tape.length / TICK_RATE, collected: taken };
          if (taken.length === total) return best;
        }
      }
      for (const id of this.level.rules.collectible_ids) {
        const found = collected.includes(id) ? null : this.pickUp(id, visit);
        if (found) queue.push(found);
      }
      for (const to of this.surfaces.values()) {
        const found = to.id !== visit.surface.id && this.isNear(visit.surface, to) ? this.findTechnique(visit, to) : null;
        if (found) queue.push(found);
      }
    }
    return best;
  }

  /** Prende una moneta vicina e torna con i piedi per terra. `null` se non si può, o se costa una caduta. */
  private pickUp(id: string, visit: Visit): Visit | null {
    const { position } = this.level.scene.entities.find((entity) => entity.id === id)!.transform;
    if (rectGap(position, [0, 0], this.centerOf(visit.surface, visit.state.tick), visit.surface.half) > COIN_REACH) return null;
    const { sim } = this;
    const { deaths } = visit.state;
    for (const jumpAt of COIN_JUMPS) {
      const inputs = this.collect(id, position, visit, jumpAt);
      while (inputs && !sim.state.grounded && inputs.length < MAX_ATTEMPT_TICKS && sim.state.deaths === deaths) {
        const input = this.steer(this.landingPoint(visit.surface, 0, null), false, PERFECT, false);
        sim.step(input);
        inputs.push(input);
      }
      const surface = sim.state.grounded && sim.state.ground ? this.surfaces.get(sim.state.ground) : undefined;
      if (inputs && surface && sim.state.deaths === deaths && sim.state.status === 'playing') {
        return { surface, state: sim.save(), tape: [...visit.tape, ...inputs], path: visit.path, steps: visit.steps };
      }
    }
    return null;
  }

  private explore(queue = [this.begin()].filter((first) => first !== null), visits = new Map<string, Visit>()): Map<string, Visit> {
    while (queue.length > 0) {
      queue.sort((a, b) => a.tape.length - b.tape.length);
      const visit = queue.shift()!;
      if (visits.has(visit.surface.id)) continue;
      visits.set(visit.surface.id, visit);
      for (const to of this.surfaces.values()) {
        if (visits.has(to.id) || !this.isNear(visit.surface, to)) continue;
        const found = this.findTechnique(visit, to);
        if (found) queue.push(found);
      }
    }
    return visits;
  }

  /**
   * Parte dalle superfici del percorso, da cui il traguardo è raggiungibile, e aggiunge quelle da cui
   * si arriva a una di loro. Ciò che resta è senza uscita. Le piattaforme mobili non contano: da lì si
   * cade, e si riparte dall'ultima superficie fissa.
   */
  private findDeadEnds(visits: Map<string, Visit>, path: string[]): string[] {
    const safe = new Set(path);
    let pending = [...visits.values()].filter(({ surface }) => !safe.has(surface.id));
    const failed = new Set<string>();
    for (let found = true; found;) {
      found = false;
      pending = pending.filter((visit) => {
        const from = visit.surface;
        const leads = [...safe].some((id) => {
          const to = this.surfaces.get(id)!;
          const attempt = `${from.id} ${id}`;
          if (failed.has(attempt)) return false;
          if (this.isNear(from, to) && this.findTechnique(visit, to)) return true;
          failed.add(attempt);
          return false;
        });
        if (leads) safe.add(from.id);
        found ||= leads;
        return !leads;
      });
    }
    return pending.filter(({ surface }) => !surface.moving).map(({ surface }) => surface.id).sort();
  }

  private findTechnique(visit: Visit, to: Surface): Visit | null {
    const { surface: from, state } = visit;
    for (const technique of this.techniques(from, to)) {
      this.sim.restore(state);
      const inputs = this.goTo(from, to, technique, PERFECT);
      if (!inputs) continue;
      return {
        surface: to, state: this.sim.save(), tape: [...visit.tape, ...inputs], path: [...visit.path, to.id],
        steps: [...visit.steps, { from, to, technique, before: state, ticks: inputs.length }],
      };
    }
    return null;
  }

  private techniques(from: Surface, to: Surface): Technique[] {
    const waits = from.moving || to.moving ? Array.from({ length: 24 }, (_, index) => index * 20) : [0];
    return waits.flatMap((wait): Technique[] => [
      ...TAKEOFFS.map((takeoff): Technique => ({ mode: 'jump', takeoff, wait })),
      { mode: 'walk', takeoff: 0, wait },
    ]);
  }

  private isNear(from: Surface, to: Surface): boolean {
    const phases = from.moving || to.moving ? 12 : 1;
    for (let phase = 0; phase < phases; phase++) {
      const tick = phase * 40;
      const [a, b] = [this.centerOf(from, tick), this.centerOf(to, tick)];
      if (b[1] - a[1] <= PLAYER.jumpHeight + 0.1 && rectGap(a, from.half, b, to.half) <= MAX_GAP) return true;
    }
    return false;
  }

  // Movimento

  /** Prova a passare da una superficie a un'altra. Restituisce i comandi usati, o `null` se fallisce. */
  private goTo(from: Surface, to: Surface, technique: Technique, error: Error): Input[] | null {
    if (technique.trail) return this.retrace(to, technique.trail, error);
    const { sim } = this;
    const { deaths } = sim.state;
    const inputs: Input[] = [];
    const wait = Math.max(0, technique.wait + error.wait);
    const takeoff = technique.takeoff + error.takeoff;
    let jumped = false;
    let late = 0;
    /** Dove atterrare dopo aver scavalcato un pericolo, se c'è posto prima del bordo. */
    let beyond: Point | null = null;
    while (inputs.length < wait + MAX_ATTEMPT_TICKS) {
      const { grounded, ground } = sim.state;
      if (grounded && ground === to.id) return inputs;
      if (sim.state.deaths > deaths || sim.state.status === 'completed') return null;
      let input = IDLE;
      if (inputs.length >= wait) {
        if (grounded) beyond = null;
        const onStart = grounded && ground === from.id;
        let aim = this.landingPoint(to, grounded ? 30 : 10, onStart ? from : null);
        let jump = false;
        if (onStart) {
          const hazard = this.hazardAhead(aim);
          if (hazard) beyond = this.pointBeyond(from, aim);
          jump = hazard || (technique.mode === 'jump' && takeoff >= 0 && Math.min(this.edgeDistance(from, aim), this.wallDistance(to)) <= takeoff);
          if (jump) jumped = true;
        } else if (!jumped && !grounded && technique.mode === 'jump') {
          // In ritardo: si salta dopo il bordo, finché le regole lo permettono.
          jump = ++late > -takeoff * 10;
          if (jump) jumped = true;
        }
        if (grounded) jumped = jump;
        if (beyond) aim = beyond;
        input = this.steer(aim, jump, error, grounded);
      }
      sim.step(input);
      inputs.push(input);
    }
    return null;
  }

  /** Rifà un passaggio visto fare, con gli errori di una persona: si guarda dove andare, non si ripetono i tasti. */
  private retrace(to: Surface, { inputs: shown, feet }: Trail, error: Error): Input[] | null {
    const { sim } = this;
    const { deaths } = sim.state;
    const inputs: Input[] = [];
    const early = Math.round((error.takeoff / PLAYER.speed) * TICK_RATE);
    while (inputs.length < shown.length + TICK_RATE) {
      const tick = inputs.length - Math.round(error.wait);
      const ahead = feet[Math.max(0, tick) + AHEAD];
      const aim: Point = ahead ? [ahead[0], ahead[2]] : this.landingPoint(to, 10, null);
      const input = this.steer(aim, shown[tick + early]?.jump ?? false, error, sim.state.grounded);
      sim.step(input);
      inputs.push(input);
      if (sim.state.grounded && sim.state.ground === to.id) return inputs;
      if (sim.state.deaths > deaths || sim.state.status === 'completed') return null;
    }
    return null;
  }

  private goToGoal(surface: Surface): Input[] | null {
    const { sim } = this;
    const { deaths } = sim.state;
    const [x, , z] = this.goal.transform.position;
    const inputs: Input[] = [];
    while (inputs.length < MAX_ATTEMPT_TICKS) {
      const input = this.steer([x, z], sim.state.grounded && sim.state.ground === surface.id && this.hazardAhead([x, z]), PERFECT, true);
      sim.step(input);
      inputs.push(input);
      if (sim.state.status === 'completed') return inputs;
      if (sim.state.deaths > deaths) return null;
    }
    return null;
  }

  private steer([x, z]: Point, jump: boolean, error: Error, grounded: boolean): Input {
    const [px, , pz] = this.sim.feet;
    const [dx, dz] = [x - px, z - pz];
    const distance = Math.sqrt(dx * dx + dz * dz);
    if (distance < 1e-6) return { x: 0, z: 0, jump };
    // Vicino al punto scelto si rallenta, per non superarlo.
    const push = Math.min(1, (distance * 5) / PLAYER.speed) * (grounded ? 1 : error.push);
    const [ux, uz] = [dx / distance, dz / distance];
    return { x: round((ux - uz * error.drift) * push), z: round((uz + ux * error.drift) * push), jump };
  }

  /** Il punto sicuro più comodo: vicino, ma non proprio sul bordo. Se la meta è più in basso, non sotto i piedi. */
  private landingPoint(to: Surface, lookahead: number, from: Surface | null): Point {
    const center = this.centerOf(to, this.sim.state.tick + (to.moving ? lookahead : 0));
    const [px, , pz] = this.sim.feet;
    let best: Point = [center[0], center[2]];
    let cost = Infinity;
    const above = from ? this.centerOf(from, this.sim.state.tick) : null;
    for (const [lx, lz] of to.landing) {
      const point: Point = [center[0] + lx, center[2] + lz];
      const covered = above && above[1] > center[1] && rectGap([point[0], 0, point[1]], [0, 0], above, from!.half) < PLAYER.radius;
      const candidate = Math.hypot(point[0] - px, point[1] - pz) + 0.35 * Math.hypot(lx, lz) + (covered ? COVERED_COST : 0);
      if (candidate < cost) [best, cost] = [point, candidate];
    }
    return best;
  }

  /** Il primo punto sicuro di `surface` oltre il pericolo che sta tra il giocatore e `aim`. */
  private pointBeyond(surface: Surface, [x, z]: Point): Point | null {
    const center = this.centerOf(surface, this.sim.state.tick);
    const [px, , pz] = this.sim.feet;
    const length = Math.hypot(x - px, z - pz);
    const [ux, uz] = [(x - px) / length, (z - pz) / length];
    const progress = (point: Point) => (point[0] - px) * ux + (point[1] - pz) * uz;
    return surface.landing
      .map(([lx, lz]): Point => [center[0] + lx, center[2] + lz])
      .filter((point) => this.hazards.some(({ min, max }) => progress(point) > 0 && segmentHitsBox([px, pz], point, min, max)))
      .sort((a, b) => Math.hypot(a[0] - px, a[1] - pz) - Math.hypot(b[0] - px, b[1] - pz))[0] ?? null;
  }

  /** Quanto manca al bordo della superficie, andando verso `aim`. */
  private edgeDistance(surface: Surface, [x, z]: Point): number {
    const center = this.centerOf(surface, this.sim.state.tick);
    const [px, , pz] = this.sim.feet;
    const length = Math.hypot(x - px, z - pz) || 1;
    const along = (position: number, direction: number, middle: number, half: number) =>
      Math.abs(direction) < 1e-6 ? Infinity : ((direction > 0 ? middle + half : middle - half) - position) / direction;
    return Math.min(along(px, (x - px) / length, center[0], surface.half[0]), along(pz, (z - pz) / length, center[2], surface.half[1]));
  }

  /** Quanto manca al fianco di una superficie più alta di un gradino. Infinito se non c'è un muro da scavalcare. */
  private wallDistance(to: Surface): number {
    const center = this.centerOf(to, this.sim.state.tick);
    const [px, py, pz] = this.sim.feet;
    return center[1] - py <= STEP_HEIGHT ? Infinity : Math.max(0, rectGap([px, py, pz], [0, 0], center, to.half) - PLAYER.radius);
  }

  /** Vero se conviene saltare subito: c'è un pericolo entro la distanza di reazione. */
  private hazardAhead([x, z]: Point): boolean {
    const [px, py, pz] = this.sim.feet;
    const length = Math.hypot(x - px, z - pz);
    if (length < 1e-6) return false;
    const [ux, uz] = [(x - px) / length, (z - pz) / length];
    return this.hazards.some(({ min, max }) => {
      if (max[1] < py || min[1] > py + PLAYER.height) return false;
      for (let ahead = 0; ahead <= Math.min(HAZARD_REACTION, length); ahead += 0.1) {
        const [hx, hz] = [px + ux * ahead, pz + uz * ahead];
        if (hx > min[0] - PLAYER.radius && hx < max[0] + PLAYER.radius && hz > min[2] - PLAYER.radius && hz < max[2] + PLAYER.radius) return true;
      }
      return false;
    });
  }

  // Misure

  private measure({ from, to, technique, before, ticks }: Step): EdgeReport {
    const { tick } = before;
    const [a, b] = [this.centerOf(from, tick), this.centerOf(to, tick)];
    const gap = rectGap(a, from.half, b, to.half);
    const [dx, dz] = [b[0] - a[0], b[2] - a[2]];
    const length = Math.hypot(dx, dz) || 1;
    let successes = 0;
    for (let trial = 0; trial < this.trials; trial++) {
      this.sim.restore(before);
      const error: Error = { takeoff: this.between(-0.5, 0.5), drift: this.between(-0.12, 0.12), push: this.between(0.75, 1), wait: from.moving || to.moving ? Math.round(this.between(-9, 9)) : 0 };
      if (this.goTo(from, to, technique, error)) successes++;
    }
    this.sim.restore(before);
    const start = this.sim.feet;
    const crosses = this.hazards.some(({ min, max }) => segmentHitsBox([start[0], start[2]], [b[0], b[2]], min, max));
    return {
      from: from.id, to: to.id,
      mechanic: from.moving || to.moving ? 'mover' : crosses ? 'hazard' : technique.mode,
      gap: round(gap), rise: round(b[1] - a[1]), heading: [round(dx / length), round(dz / length)],
      success_rate: successes / this.trials, start_tick: tick, ticks, start,
    };
  }

  private checkCollectibles(visits: Map<string, Visit>, onPath: Set<string>): PlaytestReport['collectibles'] {
    return this.level.rules.collectible_ids.map((id) => {
      if (onPath.has(id)) return { id, reachable: true, on_path: true };
      const { position } = this.level.scene.entities.find((entity) => entity.id === id)!.transform;
      const nearby = [...visits.values()]
        .map((visit) => ({ visit, distance: rectGap(position, [0, 0], this.centerOf(visit.surface, visit.state.tick), visit.surface.half) }))
        .filter(({ distance }) => distance <= COIN_REACH)
        .sort((a, b) => a.distance - b.distance)
        .slice(0, 4);
      return { id, reachable: nearby.some(({ visit }) => this.pickUp(id, visit) !== null), on_path: false };
    });
  }

  /** Corre verso la moneta e salta a `jumpAt` metri da lei. Restituisce i comandi, o `null` se non la tocca. */
  private collect(id: string, [x, , z]: Vec3, { surface, state }: Visit, jumpAt: number): Input[] | null {
    const { sim } = this;
    sim.restore(state);
    const inputs: Input[] = [];
    while (inputs.length < MAX_ATTEMPT_TICKS / 2) {
      const [px, , pz] = sim.feet;
      const jump = sim.state.grounded && (this.hazardAhead([x, z]) || Math.hypot(x - px, z - pz) <= jumpAt || this.edgeDistance(surface, [x, z]) < 0.2);
      const input = this.steer([x, z], jump, PERFECT, sim.state.grounded);
      sim.step(input);
      inputs.push(input);
      if (sim.state.collected.includes(id)) return inputs;
      if (sim.state.deaths > state.deaths || sim.state.status === 'completed') return null;
    }
    return null;
  }

  // Superfici

  private describe(entity: Entity, moving: boolean): Surface {
    const { position, scale } = entity.transform;
    const center: Vec3 = [position[0], position[1] + scale[1] / 2, position[2]];
    const half: Point = [scale[0] / 2, scale[2] / 2];
    const steps = (size: number) => {
      const reach = Math.max(0, size - EDGE_INSET);
      return reach === 0 ? [0] : [-1, -0.5, 0, 0.5, 1].map((part) => part * reach);
    };
    const landing = steps(half[0]).flatMap((x) => steps(half[1]).map((z): Point => [x, z])).filter(([x, z]) =>
      !this.hazards.some(({ min, max }) =>
        max[1] > center[1] && min[1] < center[1] + PLAYER.height &&
        center[0] + x > min[0] - HAZARD_CLEARANCE && center[0] + x < max[0] + HAZARD_CLEARANCE &&
        center[2] + z > min[2] - HAZARD_CLEARANCE && center[2] + z < max[2] + HAZARD_CLEARANCE));
    return { id: entity.id, center, half, landing, moving };
  }

  private centerOf({ id, center }: Surface, tick: number): Vec3 {
    const shift = this.sim.moverOffset(id, tick);
    return shift ? [center[0] + shift[0], center[1] + shift[1], center[2] + shift[2]] : center;
  }

  private between(low: number, high: number): number {
    this.random = (Math.imul(this.random, 1664525) + 1013904223) >>> 0;
    return low + ((high - low) * this.random) / 2 ** 32;
  }
}

const round = (value: number): number => Math.round(value * 1000) / 1000 + 0;

/** Per ora si cammina solo su blocchi non ruotati. */
const isWalkable = ({ mesh, transform: { rotation: [x, y, z] } }: Entity): boolean => mesh.primitive === 'cube' && x === 0 && y === 0 && z === 0;

function rectGap(a: Vec3, halfA: Point, b: Vec3, halfB: Point): number {
  const dx = Math.max(0, Math.abs(a[0] - b[0]) - halfA[0] - halfB[0]);
  const dz = Math.max(0, Math.abs(a[2] - b[2]) - halfA[1] - halfB[1]);
  return Math.hypot(dx, dz);
}

function segmentHitsBox(from: Point, to: Point, min: Vec3, max: Vec3): boolean {
  for (let step = 0; step <= 40; step++) {
    const [x, z] = [from[0] + ((to[0] - from[0]) * step) / 40, from[1] + ((to[1] - from[1]) * step) / 40];
    if (x > min[0] && x < max[0] && z > min[2] && z < max[2]) return true;
  }
  return false;
}
