/**
 * Annota dove si guarda mentre si gioca. La vista non cambia le regole, quindi non sta nella partita registrata: ma
 * senza, una caduta può sembrare un errore di mano quando era una cosa che non si vedeva.
 * Gira anche nel browser: niente moduli di Node.
 */
import { TICK_RATE } from './simulation.ts';

export interface Gaze {
  /** Inclinazione di partenza, in radianti sopra l'orizzonte. */
  tilt: number;
  /** Passo, direzione e inclinazione, solo quando cambiano. */
  looks: [tick: number, yaw: number, tilt: number][];
}
/** Quattro volte al secondo bastano: la vista gira piano. */
const EVERY = TICK_RATE / 4;
const round = (value: number): number => Math.round(value * 100) / 100;

export class GazeLog {
  private readonly looks: Gaze['looks'] = [];
  private readonly tilt: number;

  constructor(tilt: number) {
    this.tilt = tilt;
  }

  see(tick: number, yaw: number, tilt: number): void {
    if (tick % EVERY !== 0) return;
    const [direction, height] = [round(Math.atan2(Math.sin(yaw), Math.cos(yaw))), round(tilt)];
    const last = this.looks.at(-1);
    if (!last || last[1] !== direction || last[2] !== height) this.looks.push([tick, direction, height]);
  }

  finish(): Gaze {
    return { tilt: this.tilt, looks: this.looks };
  }
}
