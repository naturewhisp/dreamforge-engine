import type { GameEvent } from '../src/game/simulation.ts';

/** Suoni sintetizzati. Restano spenti finché chi gioca non li accende. */
export class Sound {
  private context: AudioContext | null = null;
  enabled = false;

  toggle(): boolean {
    this.enabled = !this.enabled;
    if (this.enabled) {
      this.context ??= new AudioContext();
      this.context.resume().catch(() => { this.enabled = false; });
      this.play('collect');
    }
    return this.enabled;
  }

  play(event: GameEvent): void {
    if (!this.enabled || !this.context) return;
    const notes: Record<GameEvent, [from: number, to: number, at: number, length: number, shape: OscillatorType][]> = {
      jump: [[260, 520, 0, 0.14, 'triangle']],
      land: [[130, 70, 0, 0.09, 'sine']],
      collect: [[880, 880, 0, 0.08, 'triangle'], [1320, 1320, 0.07, 0.16, 'triangle']],
      death: [[320, 90, 0, 0.35, 'sawtooth']],
      complete: [[523, 523, 0, 0.16, 'triangle'], [659, 659, 0.14, 0.16, 'triangle'], [784, 784, 0.28, 0.16, 'triangle'], [1047, 1047, 0.42, 0.5, 'triangle']],
    };
    const now = this.context.currentTime;
    for (const [from, to, at, length, shape] of notes[event]) {
      const [oscillator, gain] = [this.context.createOscillator(), this.context.createGain()];
      oscillator.type = shape;
      oscillator.frequency.setValueAtTime(from, now + at);
      oscillator.frequency.exponentialRampToValueAtTime(to, now + at + length);
      gain.gain.setValueAtTime(shape === 'sawtooth' ? 0.05 : 0.14, now + at);
      gain.gain.exponentialRampToValueAtTime(0.001, now + at + length);
      oscillator.connect(gain).connect(this.context.destination);
      oscillator.start(now + at);
      oscillator.stop(now + at + length);
    }
  }
}
