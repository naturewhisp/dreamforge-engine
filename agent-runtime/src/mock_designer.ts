/**
 * Progettista simulato: modifica il progetto con regole e scelte casuali ripetibili, senza AI.
 *
 * Occupa il posto dell'agente Level Designer finché non c'è un modello, e resta poi come termine
 * di paragone: un agente vero deve fare meglio di così a parità di tentativi.
 */
import { targetDifficulty, type Aspect, type GameConcept } from '@dreamforge/engine-web';
import type { Blueprint, Step } from './blueprint.ts';

/** Ciò che il progettista guarda di una prova di gioco. */
export interface Measured { playtest: { edges: { to: string; success_rate: number }[]; duration_s: number } | null }

const MAX_STEPS = 22;
const MIN_STEPS = 4;

export class MockDesigner {
  private state: number;
  private readonly concept: GameConcept;

  constructor(concept: GameConcept, seed: number) {
    this.concept = concept;
    this.state = seed >>> 0;
  }

  /** Il punto di partenza più ingenuo: una fila dritta di piattaforme uguali. */
  static naive(seed: number): Blueprint {
    const step: Step = { direction: 0, gap: 2, rise: 0, width: 5, depth: 5, hazard: false, travel: 0, detour: null };
    return { seed, steps: Array.from({ length: 6 }, () => ({ ...step })) };
  }

  propose(current: Blueprint, focus: Aspect, card: Measured): Blueprint {
    const steps = structuredClone(current.steps);
    // Ogni tanto si cambia qualcosa a caso, per non restare bloccati.
    const change = this.random() < 0.25 ? this.pick(['difficulty', 'variety', 'pacing', 'exploration', 'readability'] as const) : focus;
    this[change](steps, card);
    if (this.random() < 0.3) this.variety(steps);
    return { ...current, steps };
  }

  /** Avvicina alla curva voluta il passaggio che se ne discosta di più, o uno dei peggiori. */
  private difficulty(steps: Step[], card: Measured): void {
    const edges = card.playtest?.edges ?? [];
    const errors = edges
      .map(({ to, success_rate }, index) => {
        const target = targetDifficulty(index, edges.length, this.concept);
        return { to, target, error: 1 - success_rate - target };
      })
      .sort((a, b) => Math.abs(b.error) - Math.abs(a.error));
    const chosen = errors[Math.floor(this.random() * Math.min(4, errors.length))];
    const step = steps[Number(chosen?.to.split('_')[1]) - 1];
    if (!chosen || !step) return this.variety(steps);
    step.gap = clamp(gapFor(chosen.target, step.rise) + this.between(-0.35, 0.35), 0.8, 5);
  }

  private variety(steps: Step[]): void {
    const step = this.pick(steps);
    switch (Math.floor(this.random() * 6)) {
      case 0: step.direction = (step.direction + this.pick([1, 7, 2, 6])) % 8; break;
      case 1: step.rise = round(this.between(-1.6, 1.4)); break;
      case 2: step.gap = round(this.between(0.8, 4.4)); break;
      case 3:
        step.hazard = !step.hazard;
        if (step.hazard) Object.assign(step, { travel: 0, width: Math.max(step.width, 5), depth: Math.max(step.depth, 5) });
        break;
      case 4:
        step.travel = step.travel > 0 || step === steps.at(-1) ? 0 : round(this.between(2, 4));
        if (step.travel > 0) Object.assign(step, { hazard: false, detour: null });
        break;
      default: Object.assign(step, { width: round(this.between(2.2, 6)), depth: round(this.between(2.2, 6)), hazard: false });
    }
  }

  private pacing(steps: Step[], card: Measured): void {
    const short = (card.playtest?.duration_s ?? 0) < this.concept.target_time_s;
    const index = Math.floor(this.random() * steps.length);
    if (short && steps.length < MAX_STEPS) steps.splice(index, 0, { ...steps[index]!, direction: (steps[index]!.direction + this.pick([0, 0, 1, 7])) % 8, detour: null });
    else if (!short && steps.length > MIN_STEPS) steps.splice(index, 1);
  }

  private exploration(steps: Step[]): void {
    const free = steps.filter(({ travel }) => travel === 0);
    if (free.length === 0) return;
    const step = this.pick(free);
    step.detour = step.detour && this.random() < 0.3 ? null : { side: this.pick([1, -1] as const), gap: round(this.between(1.5, 3.2)), rise: round(this.between(-0.4, 1)) };
  }

  /** Raddrizza una svolta, così la meta successiva torna davanti alla telecamera. */
  private readability(steps: Step[]): void {
    const index = 1 + Math.floor(this.random() * (steps.length - 1));
    const [previous, step] = [steps[index - 1]!, steps[index]!];
    const turn = (step.direction - previous.direction + 8) % 8;
    if (turn !== 0) step.direction = (step.direction + (turn > 4 ? 1 : 7)) % 8;
    else step.rise = round(step.rise / 2);
  }

  private random(): number {
    this.state = (Math.imul(this.state, 1664525) + 1013904223) >>> 0;
    return this.state / 2 ** 32;
  }

  private between(low: number, high: number): number {
    return low + (high - low) * this.random();
  }

  private pick<T>(items: readonly T[]): T {
    return items[Math.floor(this.random() * items.length)]!;
  }
}

/**
 * Vuoto che dà circa la difficoltà voluta. Ricavato dalle misure del giocatore simulato: fino a
 * 3,4 m un salto in piano riesce sempre, poi peggiora in fretta; salire accorcia la portata.
 */
const gapFor = (difficulty: number, rise: number): number => 3.4 + 2 * difficulty - 0.6 * Math.max(0, rise) + 0.2 * Math.max(0, -rise);

const round = (value: number): number => Math.round(value * 100) / 100 + 0;
const clamp = (value: number, low: number, high: number): number => round(Math.max(low, Math.min(high, value)));
