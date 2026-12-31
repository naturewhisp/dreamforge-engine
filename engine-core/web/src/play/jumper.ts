/**
 * Il giocatore con limiti umani, alle prese con i giochi di salti. Fa solo ciò che si fa davvero: preme una di otto
 * direzioni, che la telecamera gira con sé, salta, e gira la vista.
 *
 * Per decidere usa un'immaginazione semplice (scatole, gravità, spinta), duecento volte più veloce del motore. A dire
 * com'è andata è sempre il motore. Sa dove deve andare, come chi guarda il tetto dopo; non sa come si fa ad arrivarci.
 */
import { boundingBox } from '../geometry.ts';
import { tour } from '../game/playtest.ts';
import { GameSimulation, IDLE, PLAYER, TICK_RATE, moverPosition, type Input } from '../game/simulation.ts';
import type { Level, Mover } from '../game/types.ts';
import type { Vec3 } from '../types.ts';
import { Player, type Game, type Limits, type Move } from './player.ts';

const DT = 1 / TICK_RATE;
const [GRAVITY, JUMP, RUN_PUSH, AIR_PUSH] = [24, 9, 60, 30];
/** Quanto si può sporgere da un bordo restando in piedi, e quanto è alto un gradino. */
const [LEDGE, STEP] = [0.12, 0.25];
/** Oltre questa distanza da un pericolo o da un bordo ci si sente al sicuro: chi gioca si tiene in mezzo. */
const SAFE = 1;
/** Per quanti passi si tiene la direzione dopo lo stacco. */
const AIR = [12, 20, 28, 36, 46];
/** Fin dove si può arrivare immaginando: ciò che è oltre non conta. */
const REACH = 14;
/** Quanto si gira la vista a ogni passo, trascinando: circa 120 gradi al secondo. */
const LOOK = 0.035;
const LOOK_STILL = 72;
/** Quanti secondi si pensa di perdere cadendo: tornare, riorientarsi, riprovare. */
const LOSS = 5;
/** La velocità con cui si conta la strada che manca, in metri al secondo. Chi gioca fa in media 3,7: con meno, andare avanti conviene sempre un po'. */
const PACE = 2;
/** Quanti punti dello schermo occupa un metro visto di lato, a 720 righe e alla distanza di gioco. */
const PIXELS = 82;
/** L'inclinazione della telecamera se nessuno la tocca, in radianti: 27 gradi. */
const TILT = 0.475;

interface Box { id: string; min: Vec3; max: Vec3; mover: { base: Vec3; mover: Mover } | null }
interface Stop { id: string; kind: 'tetto' | 'moneta' | 'meta'; at: Vec3 }
interface World { solids: Box[]; hazards: Box[]; route: Stop[]; /** Metri dalla tappa alla fine della strada. */ rest: number[]; floor: number }

interface Image {
  tick: number; x: number; y: number; z: number; vx: number; vy: number; vz: number;
  ground: number; coyote: number; held: boolean; yaw: number; tilt: number;
  /** Fino a quando la telecamera non si riallinea da sola: chi l'ha appena girata la vuole ferma. */
  still: number;
  /** Metri da terra. */
  height: number;
  /** Prossima tappa, e fin dove la strada è già stata vista. */
  next: number; known: number;
  dead: boolean; closest: number; since: number;
  /** Ciò che è abbastanza vicino da contare in questa decisione. */
  solids: number[]; hazards: Box[];
}
/** `look`: prima di muoversi ci si gira, per tanti passi, a destra o a sinistra. `bend`: a metà si piega di un ottavo di giro. */
interface Plan { look: number; dir: number; hold: number; jump: number; bend: number; at: number }
interface Truth { sim: GameSimulation; yaw: number; still: number; next: number; tilt: number; /** Quota dell'ultimo tetto su cui si è stati. */ level: number }

export interface Played {
  inputs: [x: number, z: number, jump: 0 | 1, ticks: number][];
  completed: boolean;
  seconds: number;
  collected: number;
  /** Quali monete, in ordine di nome. */
  taken: string[];
  /** Da quale superficie si è caduti, ogni volta. */
  falls: string[];
  /** Quota del tempo in cui non ci si muove, e quante volte ci si è girati a guardare. */
  idle: number;
  looks: number;
}
/** `lift`: quanto ci si fa ingannare dall'altezza, da 0 (si guarda solo l'ombra) a 1 (solo il personaggio). */
export interface PlayOptions { limits: Limits; seed: number; tilt?: number; lift?: number; most_seconds?: number; /** Oltre questo numero di cadute si smette. */ most_falls?: number }

const near = (value: number, target: number, change: number) => (value < target ? Math.min(target, value + change) : Math.max(target, value - change));
const outside = (value: number, low: number, high: number) => Math.max(low - value, 0, value - high);
const turnTo = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
/** Come fa la pagina: la telecamera si riallinea piano alla corsa, ma non se si torna indietro. */
const follow = (yaw: number, vx: number, vz: number): number => {
  if (Math.hypot(vx, vz) <= 2) return yaw;
  const turn = turnTo(yaw, Math.atan2(vz, vx));
  return Math.abs(turn) < 2.3 ? yaw + turn * DT * 1.7 : yaw;
};
const heading = (yaw: number, dir: number): [number, number] => (dir < 0 ? [0, 0] : [Math.cos(yaw + (dir * Math.PI) / 4), Math.sin(yaw + (dir * Math.PI) / 4)]);

/** Fin dove si può sperare di saltare, in metri di vuoto e di dislivello: chi guarda il livello si fa un'idea così. */
const HOPE = { gap: 4.7, rise: 1.65 };

/** La strada che si vede a occhio: di tetto in tetto, i vuoti più corti. Non garantisce che si possa fare. */
function glance(level: Level, solids: Box[]): string[] {
  const { entities } = level.scene;
  const goal = entities.find(({ id }) => id === level.rules.goal_id)!;
  const end = goal.support.type === 'none' ? null : goal.support.target_id;
  const [sx, , sz] = level.rules.player_spawn;
  const start = solids.find(({ min, max }) => outside(sx, min[0], max[0]) + outside(sz, min[2], max[2]) === 0);
  if (!start || !end) return [];
  const ends = ({ min, max, mover }: Box): { min: Vec3; max: Vec3 }[] => (mover ? [{ min, max }, { min: min.map((value, axis) => value + mover.mover.offset[axis]!) as Vec3, max: max.map((value, axis) => value + mover.mover.offset[axis]!) as Vec3 }] : [{ min, max }]);
  const far = new Map([[start.id, 0]]);
  const from = new Map<string, string>();
  const todo = new Set(solids);
  while (todo.size > 0) {
    const here = [...todo].filter(({ id }) => far.has(id)).sort((a, b) => far.get(a.id)! - far.get(b.id)!)[0];
    if (!here || here.id === end) break;
    todo.delete(here);
    for (const there of todo) for (const a of ends(here)) for (const b of ends(there)) {
      const gap = Math.hypot(Math.max(0, a.min[0] - b.max[0], b.min[0] - a.max[0]), Math.max(0, a.min[2] - b.max[2], b.min[2] - a.max[2]));
      const way = far.get(here.id)! + gap * gap + 1;
      if (gap <= HOPE.gap && b.max[1] - a.max[1] <= HOPE.rise && way < (far.get(there.id) ?? Infinity)) { far.set(there.id, way); from.set(there.id, here.id); }
    }
  }
  const route: string[] = [];
  for (let id: string | undefined = far.has(end) ? end : undefined; id; id = from.get(id)) route.unshift(id);
  return route;
}

/** La strada di chi vuole tutte le monete: l'ordine in cui il giro perfetto tocca tetti e monete. */
function readWorld(level: Level): World {
  const { entities, bounds } = level.scene;
  const { hazard_ids, collectible_ids, goal_id, movers } = level.rules;
  const role = new Set([goal_id, ...hazard_ids, ...collectible_ids]);
  const box = (entity: (typeof entities)[number]): Box => {
    const mover = movers.find(({ entity_id }) => entity_id === entity.id);
    return { id: entity.id, ...boundingBox(entity), mover: mover ? { base: entity.transform.position, mover } : null };
  };
  const place = (id: string) => entities.find((entity) => entity.id === id)!.transform.position;
  const solids = entities.filter(({ id }) => !role.has(id)).map(box);
  const route: Stop[] = [];
  const best = tour(level);
  if (!best) for (const id of glance(level, solids)) route.push({ id, kind: 'tetto', at: place(id) });
  if (!best && route.length === 0) throw new Error('verso il traguardo non si vede nessuna strada');
  const sim = new GameSimulation(level);
  let last: string | null = null;
  for (const input of best?.tape ?? []) {
    sim.step(input);
    for (const id of sim.state.collected) if (!route.some((stop) => stop.id === id)) route.push({ id, kind: 'moneta', at: place(id) });
    if (sim.state.ground && sim.state.ground !== last) { last = sim.state.ground; route.push({ id: last, kind: 'tetto', at: place(last) }); }
  }
  sim.dispose();
  route.push({ id: goal_id, kind: 'meta', at: place(goal_id) });
  const rest = [0];
  for (let index = route.length - 1; index > 0; index--) rest.unshift(rest[0]! + Math.hypot(route[index]!.at[0] - route[index - 1]!.at[0], route[index]!.at[2] - route[index - 1]!.at[2]));
  return { solids, hazards: entities.filter(({ id }) => hazard_ids.includes(id)).map(box), route, rest, floor: bounds.min[1] };
}

const shift = ({ mover }: Box, tick: number): Vec3 => (mover ? moverPosition([0, 0, 0], mover.mover, tick) : [0, 0, 0]);

export class Jumping implements Game<Truth, Image, Plan> {
  readonly world: World;
  readonly rest: Move = { look: 0, dir: -1, jump: 0 };
  private readonly lift: number;
  constructor(level: Level, lift = 0) { [this.world, this.lift] = [readWorld(level), lift]; }

  upset = ({ sim }: Truth): boolean => sim.events.includes('death');

  look({ sim, yaw, still, next, tilt, level }: Truth): Image {
    const { state: { tick, velocity: [vx, vy, vz], ground, grounded, coyote, jumpHeld }, feet: [x, y, z] } = sim;
    // Appesi a uno spigolo il motore regge, ma non dice su che cosa: chi guarda lo vede.
    const holds = ({ id, min, max }: Box, index: number) => { const [dx, dy, dz] = shift(this.world.solids[index]!, tick); return ground === null ? Math.abs(max[1] + dy - y) < 0.5 && outside(x, min[0] + dx, max[0] + dx) + outside(z, min[2] + dz, max[2] + dz) < PLAYER.radius * 1.5 : id === ground; };
    const on = grounded ? this.world.solids.findIndex(holds) : -1;
    return { tick, x, y, z, vx, vy, vz, ground: on, coyote, held: jumpHeld, yaw, still, height: Math.max(0, y - level), tilt, next, known: next, dead: false, closest: Infinity, since: 0, solids: [], hazards: [] };
  }

  /** Arrivati su un tetto, la tappa dopo è una cosa nuova: bisogna trovarla con gli occhi. */
  sights = ({ next }: Truth): string[] => [`tappa ${next}`, `tappa ${next + 1}`];

  /**
   * In profondità un errore di pochi punti sullo schermo vale molto di più che di lato, e dipende da quanto si guarda
   * dall'alto. In volo c'è anche un inganno: sullo schermo «più in alto» e «più avanti» sono la stessa cosa. Chi guarda
   * il personaggio e non la sua ombra crede di essere più avanti di quanto è.
   */
  blur(image: Image, [ahead, aside]: readonly number[], noticed: (sight: string) => boolean): Image {
    const [fx, fz] = [Math.cos(image.yaw), Math.sin(image.yaw)];
    const [depth, side] = [ahead! / (PIXELS * Math.sin(image.tilt)) + (this.lift * image.height) / Math.tan(image.tilt), aside! / PIXELS];
    let [x, z] = [image.x + fx * depth - fz * side, image.z + fz * depth + fx * side];
    if (image.ground >= 0) {
      // Chi è in piedi su un tetto sa di esserci sopra.
      const { min, max } = this.world.solids[image.ground]!;
      const [dx, , dz] = shift(this.world.solids[image.ground]!, image.tick);
      [x, z] = [Math.max(min[0] + dx, Math.min(max[0] + dx, x)), Math.max(min[2] + dz, Math.min(max[2] + dz, z))];
    }
    const known = noticed(`tappa ${image.next}`) ? (noticed(`tappa ${image.next + 1}`) ? image.next + 1 : image.next) : image.next - 1;
    const { solids, hazards } = this.world;
    const close = ({ min, max, mover }: Box) => mover !== null || outside(x, min[0], max[0]) + outside(z, min[2], max[2]) < REACH;
    return { ...image, x, z, known, solids: solids.flatMap((solid, index) => (close(solid) ? [index] : [])), hazards: hazards.filter(close) };
  }

  copy = (image: Image): Image => ({ ...image, closest: Infinity, since: 0 });

  imagine(image: Image, { dir = -1, jump = 0, look = 0 }: Move): void {
    if (image.dead) return;
    const { solids, floor } = this.world;
    const grounded = image.ground >= 0;
    const [hx, hz] = heading(image.yaw, dir);
    const push = (grounded ? RUN_PUSH : AIR_PUSH) * DT;
    if (grounded && solids[image.ground]!.mover) {
      const [from, to] = [shift(solids[image.ground]!, image.tick), shift(solids[image.ground]!, image.tick + 1)];
      [image.x, image.y, image.z] = [image.x + to[0] - from[0], image.y + to[1] - from[1], image.z + to[2] - from[2]];
    }
    image.tick++;
    image.since++;
    [image.vx, image.vz] = [near(image.vx, hx * PLAYER.speed, push), near(image.vz, hz * PLAYER.speed, push)];
    image.vy = grounded ? 0 : Math.max(image.vy - GRAVITY * DT, -25);
    if (jump && !image.held && image.coyote > 0) [image.vy, image.coyote] = [JUMP, 0];
    image.held = jump === 1;
    let [x, y, z] = [image.x + image.vx * DT, image.y + image.vy * DT, image.z + image.vz * DT];
    let ground = -1;
    for (const index of image.solids) {
      const solid = solids[index]!;
      const [dx, dy, dz] = solid.mover ? shift(solid, image.tick) : [0, 0, 0];
      const [top, low] = [solid.max[1] + dy, solid.min[1] + dy];
      const [ox, oz] = [outside(x, solid.min[0] + dx, solid.max[0] + dx), outside(z, solid.min[2] + dz, solid.max[2] + dz)];
      if (ox > PLAYER.radius || oz > PLAYER.radius) continue;
      if (image.vy <= 0 && image.y >= top - STEP && y <= top + 0.03 && ox * ox + oz * oz <= LEDGE * LEDGE) { [ground, y, image.vy] = [index, top, 0]; continue; }
      // Contro un fianco ci si ferma.
      if (y < top - STEP && y + PLAYER.height > low && ox * ox + oz * oz < PLAYER.radius * PLAYER.radius) {
        if (outside(image.x, solid.min[0] + dx, solid.max[0] + dx) >= outside(image.z, solid.min[2] + dz, solid.max[2] + dz)) [x, image.vx] = [image.x, 0];
        else [z, image.vz] = [image.z, 0];
      }
    }
    [image.x, image.y, image.z, image.ground] = [x, y, z, ground];
    image.coyote = ground >= 0 ? 6 : Math.max(0, image.coyote - 1);
    if (look !== 0) [image.yaw, image.still] = [image.yaw + look * LOOK, image.tick + LOOK_STILL];
    else if (image.tick >= image.still) image.yaw = follow(image.yaw, image.vx, image.vz);
    for (const { min, max } of image.hazards) {
      const up = Math.max(min[1] - (y + PLAYER.height - PLAYER.radius), 0, y + PLAYER.radius - max[1]);
      const away = Math.sqrt(outside(x, min[0], max[0]) ** 2 + outside(z, min[2], max[2]) ** 2 + up * up) - PLAYER.radius;
      if (away < image.closest) image.closest = away;
    }
    if (image.closest <= 0 || y < floor) { image.dead = true; return; }
    this.advance(image);
  }

  /** Se la tappa è raggiunta si passa alla successiva. */
  private advance(image: Image): void {
    const stop = this.world.route[image.next];
    if (!stop) return;
    if (stop.kind === 'tetto' ? image.ground >= 0 && this.world.solids[image.ground]!.id === stop.id : Math.hypot(stop.at[0] - image.x, stop.at[2] - image.z) < 0.6 && Math.abs(stop.at[1] - image.y - PLAYER.height / 2) < 1.1) image.next++;
  }

  /** Le mosse che verrebbero in mente: verso la meta o quasi, per un po', saltando adesso o tra poco. */
  plans(image: Image): Plan[] {
    const stay: Plan = { look: 0, dir: -1, hold: 0, jump: -1, bend: 0, at: 0 };
    const target = image.next <= image.known ? this.target(image) : null;
    if (!target) return [stay];
    const off = turnTo(image.yaw, Math.atan2(target[1] - image.z, target[0] - image.x));
    const wanted = Math.round((off * 4) / Math.PI);
    const dirs = [0, 1, -1, 2, -2].map((turn) => (wanted + turn + 8) % 8);
    if (image.ground < 0) return [stay, ...[...dirs, (wanted + 4) % 8].flatMap((dir) => [4, 8, 14, 22, 32].map((hold): Plan => ({ ...stay, dir, hold })))];
    const times = (yaw: number, dir: number) => [...new Set([0, 8, 18, this.lastMoment(image, yaw, dir)])];
    // Girarsi verso la meta e andare dritti: costa tempo, ma in avanti si vede dove si va.
    const look = Math.round(off / LOOK);
    const straight = look === 0 ? [] : [5, 20].map((hold): Plan => ({ ...stay, look, dir: 0, hold })).concat(times(image.yaw + look * LOOK, 0).flatMap((jump) => AIR.map((air) => ({ ...stay, look, dir: 0, hold: jump + air, jump }))));
    return [stay, ...straight, ...dirs.flatMap((dir): Plan[] => [
      ...[5, 10, 20, 40].map((hold) => ({ ...stay, dir, hold })),
      ...times(image.yaw, dir).flatMap((jump) => AIR.flatMap((air) => [0, 1, -1].map((bend) => ({ look: 0, dir, hold: jump + air, jump, bend, at: jump + air / 2 })))),
    ])];
  }

  /** Fra quanti passi si arriva al bordo, andando dritti: chi deve saltare lontano stacca lì. */
  private lastMoment(image: Image, yaw: number, dir: number): number {
    const solid = this.world.solids[image.ground]!;
    const [dx, , dz] = shift(solid, image.tick);
    const [hx, hz] = heading(yaw, dir);
    const room = (at: number, way: number, low: number, high: number) => (Math.abs(way) < 1e-6 ? Infinity : ((way > 0 ? high : low) - at) / way);
    const metres = Math.min(room(image.x, hx, solid.min[0] + dx, solid.max[0] + dx), room(image.z, hz, solid.min[2] + dz, solid.max[2] + dz));
    // Nei primi passi si prende velocità.
    const start = 3 * (1 - Math.min(1, Math.hypot(image.vx, image.vz) / PLAYER.speed));
    return Math.max(0, Math.round((metres / PLAYER.speed) * TICK_RATE + start) - 1);
  }

  move = ({ look, dir, hold, jump, bend, at }: Plan, now: number): Move => {
    const age = now - Math.abs(look);
    if (age < 0) return { look: Math.sign(look), dir: -1, jump: 0 };
    return { look: 0, dir: age >= hold || dir < 0 ? -1 : bend !== 0 && age >= at ? (dir + bend + 8) % 8 : dir, jump: jump >= 0 && age >= jump && age < jump + 7 ? 1 : 0 };
  };

  looking = ({ look }: Plan): number => Math.abs(look);

  settled = ({ dead, ground, vx, vz }: Image, { look, hold, jump }: Plan, now: number): boolean => {
    const age = now - Math.abs(look);
    return dead || (age >= hold && age > jump + 2 && ground >= 0 && Math.abs(vx) + Math.abs(vz) < 0.5);
  };

  cost(image: Image): { seconds: number; risk: number } {
    const spent = image.since * DT;
    const way = (this.world.rest[image.next] ?? 0) / PACE;
    const solid = image.ground >= 0 ? this.world.solids[image.ground]! : null;
    if (image.dead || !solid) return { seconds: spent + LOSS + way, risk: 1 };
    const [dx, , dz] = shift(solid, image.tick);
    const edge = Math.min(image.x - solid.min[0] - dx, solid.max[0] + dx - image.x, image.z - solid.min[2] - dz, solid.max[2] + dz - image.z);
    const target = this.target(image);
    const left = target ? Math.hypot(target[0] - image.x, target[1] - image.z) / PACE : 0;
    return { seconds: spent + left + way, risk: Math.max(0, Math.min(1, 1 - Math.min(image.closest, Math.max(0, edge)) / SAFE)) };
  }

  /** Verso dove si va: il punto più vicino della tappa, un po' all'interno. */
  private target(image: Image): [number, number] | null {
    const stop = this.world.route[image.next];
    if (!stop) return null;
    if (stop.kind !== 'tetto') return [stop.at[0], stop.at[2]];
    const solid = this.world.solids.find(({ id }) => id === stop.id)!;
    const [dx, , dz] = shift(solid, image.tick);
    const inside = (value: number, low: number, high: number) => { const inset = Math.min(0.8, (high - low) / 2); return Math.max(low + inset, Math.min(high - inset, value)); };
    return [inside(image.x, solid.min[0] + dx, solid.max[0] + dx), inside(image.z, solid.min[2] + dz, solid.max[2] + dz)];
  }
}

/** Una partita intera, con i comandi per rigiocarla. */
export function play(level: Level, { limits, seed, tilt = TILT, lift = 0, most_seconds = 180, most_falls = Infinity }: PlayOptions): Played {
  const game = new Jumping(level, lift);
  const { route } = game.world;
  const player = new Player(game, limits, seed);
  const sim = new GameSimulation(level);
  const [first, spawn] = [(route.find(({ id, kind }) => kind === 'tetto' && id !== route[0]!.id) ?? route.at(-1)!).at, level.rules.player_spawn];
  const truth: Truth = { sim, yaw: Math.atan2(first[2] - spawn[2], first[0] - spawn[0]), still: 0, next: 0, tilt, level: 0 };
  const inputs: Played['inputs'] = [];
  const falls: string[] = [];
  let [ground, idle, looks] = ['', 0, 0];
  try {
    while (sim.state.status === 'playing' && sim.state.tick < most_seconds * TICK_RATE && falls.length <= most_falls) {
      const { dir = -1, jump = 0, look = 0 } = player.act(truth);
      const [x, z] = heading(truth.yaw, dir).map((value) => Math.round(value * 1000) / 1000 + 0) as [number, number];
      const input: Input = dir < 0 ? { ...IDLE, jump: jump === 1 } : { x, z, jump: jump === 1 };
      sim.step(input);
      if (dir < 0) idle++;
      const last = inputs.at(-1);
      if (last && last[0] === input.x && last[1] === input.z && last[2] === jump) last[3]++;
      else inputs.push([input.x, input.z, jump as 0 | 1, 1]);
      const { state, events } = sim;
      if (look !== 0) { if (truth.still < state.tick) looks++; [truth.yaw, truth.still] = [truth.yaw + look * LOOK, state.tick + LOOK_STILL]; }
      else if (state.tick >= truth.still) truth.yaw = follow(truth.yaw, state.velocity[0], state.velocity[2]);
      if (events.includes('death')) {
        falls.push(ground);
        // Si riparte dall'ultimo tetto sicuro: la strada ricomincia da lì, senza le monete già prese.
        const back = route.findLastIndex((stop, index) => index < truth.next && stop.id === state.checkpoint.ground);
        truth.next = back + 1;
      }
      ground = state.ground ?? ground;
      if (state.grounded) truth.level = sim.feet[1];
      for (let moved = true; moved;) {
        const stop = route[truth.next];
        moved = false;
        if (!stop) break;
        // Un tetto saltato di slancio non si va a cercare: si riparte da dove si è.
        const ahead = route.findIndex((one, index) => index >= truth.next && index < truth.next + 3 && one.kind === 'tetto' && one.id === state.ground);
        if (state.collected.includes(stop.id)) moved = true;
        else if (ahead >= 0 && route.slice(truth.next, ahead).every(({ kind, id }) => kind === 'tetto' || state.collected.includes(id))) { truth.next = ahead; moved = true; }
        if (moved) truth.next++;
      }
    }
    return { inputs, completed: sim.state.status === 'completed', seconds: sim.state.tick / TICK_RATE, collected: sim.state.collected.length, taken: [...sim.state.collected].sort(), falls, idle: idle / sim.state.tick, looks };
  } finally {
    sim.dispose();
  }
}
