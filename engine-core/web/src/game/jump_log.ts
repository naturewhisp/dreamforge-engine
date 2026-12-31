/**
 * Il diario dei salti di una partita: da dove, verso dove, con quale mira e com'è finita. Serve a tarare
 * il giocatore simulato su chi gioca davvero (ADR-029).
 *
 * La mira si legge dalla strada fatta nel primo tratto in aria, non dalla velocità allo stacco: chi salta
 * da fermo parte con velocità zero, e senza questo i suoi salti sparirebbero.
 */
import type { Vec3 } from '../types.ts';
import { aimOf } from './aim.ts';
import { TICK_RATE, type GameSimulation, type GameState } from './simulation.ts';

export interface JumpEntry {
  from: string;
  /** Dove si è atterrati; `null` se si è caduti. */
  to: string | null;
  /** Errore di mira in gradi; `null` se non si puntava a un altro tetto. */
  degrees: number | null;
  /** Partenza da fermi o quasi. */
  standing: boolean;
  end: 'arrivato' | 'stesso tetto' | 'vuoto' | 'spuntoni';
  /** Presente e falso quando si è caduti senza aver saltato. */
  jumped?: false;
}

/** Quanto volo basta per capire dove si va: 0,2 secondi. */
const READ_TICKS = 12;
const STANDING = 1;

export class JumpLog {
  readonly entries: JumpEntry[] = [];
  private ground = 'platform_00';
  private flight: { from: string; start: Vec3; tick: number; degrees: number | null; read: boolean; standing: boolean } | null = null;

  /** Da chiamare dopo ogni passo, con lo stato di prima. */
  observe(sim: GameSimulation, before: GameState): void {
    this.ground = before.ground ?? this.ground;
    const { events, state } = sim;
    // Chi salta di nuovo aggrappato a un bordo sta ancora finendo il salto di prima.
    if (events.includes('jump') && !this.flight) {
      this.flight = { from: this.ground, start: [...before.position], tick: before.tick, degrees: null, read: false, standing: Math.hypot(before.velocity[0], before.velocity[2]) < STANDING };
    }
    const died = events.includes('death');
    // Su un bordo ci si regge senza essere su nessun tetto: non è ancora un arrivo.
    const landed = state.grounded && state.ground !== null;
    // Alla morte la posizione è già quella di ripartenza: vale l'ultima prima.
    const [position, tick] = died ? [before.position, before.tick] : [state.position, state.tick];
    if (this.flight && !this.flight.read && (tick - this.flight.tick >= READ_TICKS || died || landed)) this.read(sim, position, tick);

    if (died) {
      const surface = sim.level.scene.entities.find(({ id }) => id === this.ground)!;
      const top = surface.transform.position[1] + surface.transform.scale[1] / 2;
      const end = before.position[1] < top ? 'vuoto' : 'spuntoni';
      // Sopra gli spuntoni del proprio tetto si salta dritti, non verso il tetto dopo: lì una mira non c'è.
      const own = this.flight?.from === this.ground && end === 'spuntoni' && [0, 2].every((axis) => Math.abs(before.position[axis]! - surface.transform.position[axis]!) <= surface.transform.scale[axis]! / 2);
      this.entries.push(this.flight ? { from: this.flight.from, to: null, degrees: own ? null : this.flight.degrees, standing: this.flight.standing, end } : { from: this.ground, to: null, degrees: null, standing: false, end, jumped: false });
      this.flight = null;
    } else if (landed && this.flight) {
      const same = state.ground === this.flight.from;
      this.entries.push({ from: this.flight.from, to: state.ground, degrees: same ? null : this.flight.degrees, standing: this.flight.standing, end: same ? 'stesso tetto' : 'arrivato' });
      this.flight = null;
    }
  }

  /** Per chi gioca «cadere» è finire nel vuoto: gli spuntoni sono un'altra cosa. */
  toll(): { falls: number; spikes: number } {
    const count = (end: JumpEntry['end']) => this.entries.filter((entry) => entry.end === end).length;
    return { falls: count('vuoto'), spikes: count('spuntoni') };
  }

  private read(sim: GameSimulation, [x, , z]: Vec3, tick: number): void {
    const flight = this.flight!;
    flight.read = true;
    const seconds = Math.max(1, tick - flight.tick) / TICK_RATE;
    const entities = sim.level.scene.entities.map((entity) => {
      const offset = sim.moverOffset(entity.id);
      const [px, py, pz] = entity.transform.position;
      return offset ? { ...entity, transform: { ...entity.transform, position: [px + offset[0], py + offset[1], pz + offset[2]] as Vec3 } } : entity;
    });
    flight.degrees = aimOf(entities, flight.from, flight.start, [(x - flight.start[0]) / seconds, 0, (z - flight.start[2]) / seconds])?.degrees ?? null;
  }
}
