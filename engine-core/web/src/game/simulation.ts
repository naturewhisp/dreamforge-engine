/**
 * Regole e fisica del gioco, a passo fisso.
 *
 * È lo stesso codice nel browser, nei test e nel giocatore simulato: ciò che il verificatore
 * dimostra vale anche per chi gioca. Non usa moduli di Node né funzioni trigonometriche.
 */
import RAPIER, { type Collider, type KinematicCharacterController, type World } from '@dimforge/rapier3d-deterministic-compat';
import { boundingBox } from '../geometry.ts';
import type { Entity, Vec3 } from '../types.ts';
import type { Level, Mover } from './types.ts';

await RAPIER.init();

export const TICK_RATE = 60;
/** Cambia quando una modifica alle regole può far finire diversamente una partita registrata. */
export const RULES_VERSION = '0.2.0';
const DT = 1 / TICK_RATE;

const GRAVITY = 24;
const JUMP_SPEED = 9;
export const PLAYER = {
  radius: 0.35,
  height: 1.5,
  speed: 6,
  jumpHeight: (JUMP_SPEED * JUMP_SPEED) / (2 * GRAVITY),
} as const;
const HALF_SEGMENT = PLAYER.height / 2 - PLAYER.radius;
const GROUND_ACCELERATION = 60;
const AIR_ACCELERATION = 30;
const MAX_FALL_SPEED = 25;
/** Tolleranze a favore di chi gioca: salto appena dopo il bordo, o premuto appena prima di atterrare. */
const COYOTE_TICKS = 6;
const BUFFER_TICKS = 6;
/** Distanza che il controllore tiene dalle superfici. */
const SKIN = 0.02;
const CHECKPOINT_TICKS = 10;
/** Quanto un oggetto può entrare nel giocatore prima di schiacciarlo. */
const CRUSH_DEPTH = 0.12;

export interface Input { x: number; z: number; jump: boolean }
export const IDLE: Input = { x: 0, z: 0, jump: false };

export interface GameState {
  tick: number;
  position: Vec3;
  velocity: Vec3;
  grounded: boolean;
  /** Oggetto su cui poggia il giocatore. */
  ground: string | null;
  coyote: number;
  buffer: number;
  jumpHeld: boolean;
  collected: string[];
  deaths: number;
  /** Dove si riparte dopo una caduta. */
  checkpoint: { position: Vec3; ground: string | null; steady: number };
  status: 'playing' | 'completed';
}

export type GameEvent = 'jump' | 'land' | 'collect' | 'death' | 'complete';

interface MovingPlatform { mover: Mover; entity: Entity; base: Vec3; collider: Collider }

/** Posizione di una piattaforma mobile: parte, rallenta agli estremi e torna indietro. */
export function moverPosition(base: Vec3, { offset, period_s, phase }: Mover, tick: number): Vec3 {
  const turn = (tick * DT) / period_s + phase;
  const cycle = turn - Math.floor(turn);
  const linear = cycle < 0.5 ? cycle * 2 : 2 - cycle * 2;
  const eased = linear * linear * (3 - 2 * linear);
  return [base[0] + offset[0] * eased, base[1] + offset[1] * eased, base[2] + offset[2] * eased];
}

/** Vero se un giocatore con i piedi in `feet` verrebbe toccato dalla piattaforma lungo la sua corsa. */
export function inSweep(entity: Entity, { offset }: Mover, feet: Vec3): boolean {
  const { min, max } = boundingBox(entity);
  const player: [low: Vec3, high: Vec3] = [[feet[0] - PLAYER.radius, feet[1] + SKIN, feet[2] - PLAYER.radius], [feet[0] + PLAYER.radius, feet[1] + PLAYER.height, feet[2] + PLAYER.radius]];
  return ([0, 1, 2] as const).every((axis) => player[1][axis] > min[axis] + Math.min(0, offset[axis]) && player[0][axis] < max[axis] + Math.max(0, offset[axis]));
}

export class GameSimulation {
  state: GameState;
  readonly level: Level;
  /** Ciò che è successo nell'ultimo passo, per suoni ed effetti. */
  events: GameEvent[] = [];
  private readonly world: World;
  private readonly controller: KinematicCharacterController;
  private readonly player: Collider;
  private readonly solids = new Map<number, string>();
  private readonly movers = new Map<string, MovingPlatform>();
  private readonly hazards: Collider[] = [];
  private readonly collectibles = new Map<string, Collider>();
  private readonly goal: Collider;
  private readonly floor: number;
  private readonly probe = new RAPIER.Ball(PLAYER.radius - 0.05);
  /** La parte interna del giocatore: se un solido arriva fin qui, lo sta schiacciando. */
  private readonly core = new RAPIER.Capsule(HALF_SEGMENT, PLAYER.radius - CRUSH_DEPTH);

  constructor(level: Level) {
    this.level = level;
    const { scene, rules } = level;
    this.floor = scene.bounds.min[1];
    this.world = new RAPIER.World({ x: 0, y: 0, z: 0 });
    this.world.timestep = DT;
    const hazards = new Set(rules.hazard_ids);
    const collectibles = new Set(rules.collectible_ids);
    const moving = new Map(rules.movers.map((mover) => [mover.entity_id, mover]));
    let goal: Collider | undefined;
    for (const entity of scene.entities) {
      const trigger = entity.id === rules.goal_id || hazards.has(entity.id) || collectibles.has(entity.id);
      const collider = this.world.createCollider(describe(entity).setSensor(trigger));
      if (entity.id === rules.goal_id) goal = collider;
      else if (hazards.has(entity.id)) this.hazards.push(collider);
      else if (collectibles.has(entity.id)) this.collectibles.set(entity.id, collider);
      else this.solids.set(collider.handle, entity.id);
      const mover = moving.get(entity.id);
      if (mover) this.movers.set(entity.id, { mover, entity, base: entity.transform.position, collider });
    }
    this.goal = goal!;
    this.player = this.world.createCollider(RAPIER.ColliderDesc.capsule(HALF_SEGMENT, PLAYER.radius));
    this.controller = this.world.createCharacterController(SKIN);
    this.controller.setNormalNudgeFactor(1e-3);
    this.controller.enableAutostep(0.25, 0.2, true);
    this.state = {
      tick: 0, position: this.spawn(), velocity: [0, 0, 0], grounded: true, ground: null, coyote: COYOTE_TICKS, buffer: 0,
      jumpHeld: false, collected: [], deaths: 0, checkpoint: { position: this.spawn(), ground: null, steady: 0 }, status: 'playing',
    };
    this.restore(this.state);
  }

  /** Libera la memoria di Rapier, che non passa dal garbage collector. */
  dispose(): void {
    this.world.free();
  }

  get feet(): Vec3 {
    const [x, y, z] = this.state.position;
    return [x, y - PLAYER.height / 2 - SKIN, z];
  }

  save(): GameState {
    return structuredClone(this.state);
  }

  restore(state: GameState): void {
    this.state = structuredClone(state);
    this.placeMovers(this.state.tick);
    this.player.setTranslation(toVector(this.state.position));
    this.world.step();
  }

  /** Spostamento di una piattaforma mobile rispetto alla posizione scritta nella scena. */
  moverOffset(id: string, tick = this.state.tick): Vec3 | null {
    const moving = this.movers.get(id);
    return moving ? moverPosition([0, 0, 0], moving.mover, tick) : null;
  }

  step({ x, z, jump }: Input): void {
    this.events = [];
    const { state } = this;
    if (state.status === 'completed') return;
    const [vx, vy, vz] = state.velocity;

    // Le piattaforme si muovono prima, e portano con sé chi ci sta sopra.
    const carrier = state.grounded && state.ground ? this.movers.get(state.ground) : undefined;
    const carry: Vec3 = [0, 0, 0];
    if (carrier) {
      const [from, to] = [moverPosition(carrier.base, carrier.mover, state.tick), moverPosition(carrier.base, carrier.mover, state.tick + 1)];
      for (const axis of [0, 1, 2] as const) carry[axis] = to[axis] - from[axis];
    }
    if (this.movers.size > 0) {
      this.placeMovers(state.tick + 1);
      this.player.setTranslation(toVector([state.position[0] + carry[0], state.position[1] + carry[1], state.position[2] + carry[2]]));
      this.world.step();
    }

    // A terra la velocità verticale è zero: spingere contro il suolo rallenterebbe la corsa.
    const length = Math.max(1, Math.sqrt(x * x + z * z));
    const change = (state.grounded ? GROUND_ACCELERATION : AIR_ACCELERATION) * DT;
    const speed: Vec3 = [approach(vx, (x / length) * PLAYER.speed, change), state.grounded ? 0 : Math.max(vy - GRAVITY * DT, -MAX_FALL_SPEED), approach(vz, (z / length) * PLAYER.speed, change)];

    state.buffer = jump && !state.jumpHeld ? BUFFER_TICKS : Math.max(0, state.buffer - 1);
    state.jumpHeld = jump;
    if (state.buffer > 0 && state.coyote > 0) {
      speed[1] = JUMP_SPEED;
      state.buffer = 0;
      state.coyote = 0;
      this.events.push('jump');
    }

    const desired = { x: speed[0] * DT, y: speed[1] * DT, z: speed[2] * DT };
    // Salendo non serve agganciarsi al suolo: annullerebbe l'inizio del salto.
    if (speed[1] > 0) this.controller.disableSnapToGround();
    else this.controller.enableSnapToGround(0.15);
    this.controller.computeColliderMovement(this.player, desired, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS);
    const moved = this.controller.computedMovement();
    const wasGrounded = state.grounded;
    state.grounded = speed[1] <= 0 && this.controller.computedGrounded();
    if (state.grounded) {
      state.coyote = COYOTE_TICKS;
      speed[1] = 0;
      if (!wasGrounded) this.events.push('land');
    } else {
      state.coyote = Math.max(0, state.coyote - 1);
      // Una testata contro un soffitto interrompe la salita.
      if (speed[1] > 0 && moved.y < desired.y - 1e-4) speed[1] = 0;
    }
    // Contro un ostacolo si perde la spinta, invece di accumularla.
    speed[0] = clampTowardsZero(speed[0], moved.x / DT);
    speed[2] = clampTowardsZero(speed[2], moved.z / DT);

    state.velocity = speed;
    state.position = [state.position[0] + carry[0] + moved.x, state.position[1] + carry[1] + moved.y, state.position[2] + carry[2] + moved.z];
    state.tick++;
    this.player.setTranslation(toVector(state.position));
    state.ground = state.grounded ? this.findGround() : null;
    this.updateCheckpoint();
    this.applyRules();
  }

  private applyRules(): void {
    const { state } = this;
    if (this.touches(this.goal)) {
      state.status = 'completed';
      this.events.push('complete');
      return;
    }
    for (const [id, collider] of this.collectibles) {
      if (!state.collected.includes(id) && this.touches(collider)) {
        state.collected.push(id);
        this.events.push('collect');
      }
    }
    if (this.feet[1] < this.floor || this.hazards.some((hazard) => this.touches(hazard)) || this.isCrushed()) this.die();
  }

  /** Una piattaforma mobile spinge chi incontra, ma non può attraversarlo. */
  private isCrushed(): boolean {
    return this.movers.size > 0 && this.world.intersectionWithShape(
      toVector(this.state.position), this.player.rotation(), this.core, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, undefined, this.player,
    ) !== null;
  }

  private die(): void {
    const { state } = this;
    Object.assign(state, { position: [...state.checkpoint.position], velocity: [0, 0, 0], grounded: true, ground: null, coyote: COYOTE_TICKS, buffer: 0, deaths: state.deaths + 1 });
    this.player.setTranslation(toVector(state.position));
    this.events.push('death');
  }

  /**
   * Una piattaforma fissa diventa punto di ripartenza dopo che ci si è rimasti sopra per un attimo,
   * fuori dalla corsa delle piattaforme mobili: altrimenti si ripartirebbe schiacciati.
   */
  private updateCheckpoint(): void {
    const { checkpoint, ground, position } = this.state;
    if (!ground || this.movers.has(ground)) return;
    if (checkpoint.ground === null) checkpoint.ground = ground;
    if (ground === checkpoint.ground) {
      checkpoint.steady = 0;
      return;
    }
    if ([...this.movers.values()].some(({ entity, mover }) => inSweep(entity, mover, this.feet))) return;
    // Toccare un pericolo proprio adesso farebbe ripartire lì dentro, e morire a ogni passo per sempre.
    if (++checkpoint.steady >= CHECKPOINT_TICKS && !this.hazards.some((hazard) => this.touches(hazard))) this.state.checkpoint = { position: [...position], ground, steady: 0 };
  }

  private spawn(): Vec3 {
    const [x, y, z] = this.level.rules.player_spawn;
    return [x, y + PLAYER.height / 2 + SKIN, z];
  }

  private touches(other: Collider): boolean {
    return this.player.shape.intersectsShape(this.player.translation(), this.player.rotation(), other.shape, other.translation(), other.rotation());
  }

  /** Che cosa c'è sotto i piedi. Il controllore non lo dice quando il giocatore è fermo. */
  private findGround(): string | null {
    const [x, y, z] = this.state.position;
    const hit = this.world.castShape(
      { x, y: y - HALF_SEGMENT, z }, { x: 0, y: 0, z: 0, w: 1 }, { x: 0, y: -1, z: 0 }, this.probe, 0, 0.3, true,
      RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, undefined, this.player,
    );
    return hit ? (this.solids.get(hit.collider.handle) ?? null) : null;
  }

  private placeMovers(tick: number): void {
    for (const { mover, base, collider } of this.movers.values()) collider.setTranslation(toVector(moverPosition(base, mover, tick)));
  }
}

const toVector = ([x, y, z]: Vec3) => ({ x, y, z });
const approach = (value: number, target: number, change: number): number => (value < target ? Math.min(target, value + change) : Math.max(target, value - change));

/** Riduce la velocità a quella effettiva, senza mai aumentarla né invertirla. */
function clampTowardsZero(wanted: number, actual: number): number {
  if (wanted > 0) return Math.max(0, Math.min(wanted, actual));
  return Math.min(0, Math.max(wanted, actual));
}

function describe({ mesh, transform: { position, rotation, scale: [x, y, z] } }: Entity) {
  const [qx, qy, qz, qw] = rotation;
  const shape = (() => {
    switch (mesh.primitive) {
      case 'cube': return RAPIER.ColliderDesc.cuboid(x / 2, y / 2, z / 2);
      case 'sphere': return RAPIER.ColliderDesc.ball(x / 2);
      case 'cylinder': return RAPIER.ColliderDesc.cylinder(y / 2, x / 2);
      case 'capsule': return RAPIER.ColliderDesc.capsule(y / 4, x / 4);
      case 'plane': return RAPIER.ColliderDesc.cuboid(x / 2, 0.01, z / 2);
    }
  })();
  return shape.setTranslation(...position).setRotation({ x: qx, y: qy, z: qz, w: qw });
}
