import type { GameEvent } from '../src/game/simulation.ts';

/** Quanto è più bassa la musica rispetto al file: gli effetti devono restare in primo piano. */
const MUSIC_GAIN = 0.35;
const FADE_S = 0.4;

/** Effetti sintetizzati e, se il gioco ne ha una, la sua musica. Tutto spento finché chi gioca non accende. */
export class Sound {
  private context: AudioContext | null = null;
  private file: string | null;
  private track: GainNode | null = null;
  enabled = false;

  /** `file` è la musica del gioco in base64: così la pagina non deve scaricare altro. */
  constructor(file: string | null) {
    this.file = file;
  }

  get music(): 'assente' | 'spenta' | 'accesa' {
    return this.track ? (this.enabled ? 'accesa' : 'spenta') : this.file ? 'spenta' : 'assente';
  }

  private async startMusic(context: AudioContext, file: string): Promise<void> {
    const source = context.createBufferSource();
    source.buffer = await context.decodeAudioData(Uint8Array.from(atob(file), (char) => char.charCodeAt(0)).buffer);
    source.loop = true;
    this.track = context.createGain();
    this.track.gain.value = this.enabled ? MUSIC_GAIN : 0;
    source.connect(this.track).connect(context.destination);
    source.start();
  }

  toggle(): boolean {
    this.enabled = !this.enabled;
    if (this.enabled) {
      this.context ??= new AudioContext();
      this.context.resume().catch(() => { this.enabled = false; });
      this.play('collect');
      if (this.file && !this.track) {
        const file = this.file;
        // Una musica illeggibile non deve togliere gli effetti.
        this.startMusic(this.context, file).catch(() => { this.file = null; });
      }
    }
    if (this.context && this.track) this.track.gain.setTargetAtTime(this.enabled ? MUSIC_GAIN : 0, this.context.currentTime, FADE_S / 3);
    return this.enabled;
  }

  /** A pagina nascosta la musica si ferma: sul telefono continuerebbe in tasca. */
  hide(hidden: boolean): void {
    if (this.context && this.enabled) (hidden ? this.context.suspend() : this.context.resume()).catch(() => {});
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
