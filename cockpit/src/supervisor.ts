/**
 * Fa vivere un progetto alla volta: crea, sogna, si ferma, riprende (ADR-041, ADR-042). Non lavora lui: avvia i comandi
 * che si possono usare anche da soli, li ascolta e li mette in pausa. Se sparisce, si fermano da soli e non si perde niente.
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { BECAUSE, HABITS, rested, sleepy, type Habits, type Phase, type SleepRule, type WakeRule } from '../../method/rhythm.ts';

/** Come nel sonno: prima si rivive, poi si varia, poi si immagina. Al risveglio si racconta. */
export type Stage = 'rivivere' | 'variare' | 'immaginare' | 'risveglio';
export interface Beat { at: string; phase: Phase; stage?: Stage; because?: string; /** Presente se l'ha voluto la persona. */ by?: 'persona'; /** Sorprese già viste fino a qui. */ seen?: number }
export interface Jobs { /** `null` se il progetto non ha un lavoro del giorno. */ day: string[] | null; night: { stage: Stage; command: string[] }[] }
/** `known`: quante cose si sanno, per capire se un ciclo di sonno ha trovato qualcosa. */
export interface Measures { known: number; surprises: number; stuck: boolean }
export interface SupervisorOptions {
  projects: string[];
  work: (project: string) => string;
  jobs: (project: string) => Jobs;
  measure: (project: string) => Measures;
  /** Che cosa raccontare della notte. */
  dreamed?: (project: string, before: unknown) => string[];
  remember?: (project: string) => unknown;
  /** Ultimo segno di vita del lavoro, per sapere quando si è spento il computer. */
  sign?: (project: string) => string | null;
  habits?: Habits;
  /** Ogni quanto guardare se è ora di dormire, in millisecondi. */
  look?: number;
}
interface Life { project: string; child: ChildProcess | null; asked: 'dormi' | 'sveglia' | null; stopping: { because: string; by?: 'persona' } | null; done: Promise<void> }

const PAUSED = 3;
const GRACE_MS = 15_000;
const MINUTE = 60_000;

export function readBeats(work: string): Beat[] {
  const file = join(work, 'ritmo.jsonl');
  return existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter((line) => line.trim() !== '').map((line) => JSON.parse(line) as Beat) : [];
}

/** Minuti passati in una fase dall'ultimo battito che soddisfa `since`. */
export function minutesIn(beats: Beat[], phase: Phase, since: (beat: Beat) => boolean, now = Date.now()): number {
  const from = beats.findLastIndex(since) + 1;
  return beats.reduce((sum, beat, index) => (index >= from && beat.phase === phase ? sum + (index + 1 < beats.length ? Date.parse(beats[index + 1]!.at) : now) - Date.parse(beat.at) : sum), 0) / MINUTE;
}
const slept = ({ phase }: Beat) => phase === 'sonno';
const awake = ({ phase }: Beat) => phase === 'veglia';

export class Supervisor {
  private readonly options: Required<SupervisorOptions>;
  private life: Life | null = null;

  constructor(options: SupervisorOptions) {
    this.options = { habits: HABITS, look: 1000, dreamed: () => [], remember: () => null, sign: () => null, ...options };
  }

  get working(): string | null {
    return this.life?.project ?? null;
  }

  resume(project: string): void {
    if (!this.options.projects.includes(project)) throw new Error(`progetto sconosciuto: ${project}`);
    if (this.life) throw new Error(this.life.project === project ? 'è già al lavoro' : `sta già lavorando «${this.life.project}»: mettilo in pausa prima`);
    const life: Life = { project, child: null, asked: null, stopping: null, done: Promise.resolve() };
    this.life = life;
    life.done = this.live(life).catch((error: Error) => this.beat(project, { phase: 'pausa', because: `errore: ${error.message}` })).finally(() => { this.life = null; });
  }

  pause(project: string): Promise<void> {
    return this.stop(project, { because: 'lo hai chiesto tu', by: 'persona' });
  }

  private async stop(project: string, why: NonNullable<Life['stopping']>): Promise<void> {
    const { life } = this;
    if (life?.project !== project) return;
    life.stopping ??= why;
    this.halt(life);
    await life.done;
  }

  sleep(project: string): void { this.ask(project, 'dormi'); }
  wake(project: string): void { this.ask(project, 'sveglia'); }

  /** Chiudere la plancia non è una pausa voluta: alla riapertura si riparte. */
  async close(): Promise<void> {
    if (this.life) await this.stop(this.life.project, { because: 'la plancia è stata chiusa' });
  }

  /** All'avvio: chi lavorava quando si è spento tutto riparte da solo. Chi è stato fermato da una persona, aspetta lei. */
  recover(): void {
    for (const project of this.options.projects) {
      const last = readBeats(this.options.work(project)).at(-1);
      if (!last || last.phase === 'riposo' || last.by === 'persona' || last.because?.startsWith('errore')) continue;
      if (last.phase !== 'pausa') {
        const sign = this.options.sign(project);
        this.beat(project, { at: sign && sign > last.at ? sign : last.at, phase: 'pausa', because: 'il computer si è spento' });
      }
      if (!this.life) this.resume(project);
    }
  }

  private ask(project: string, asked: 'dormi' | 'sveglia'): void {
    if (this.life?.project !== project) throw new Error('adesso non sta lavorando');
    this.life.asked = asked;
    if (asked === 'sveglia') this.halt(this.life);
  }

  private beat(project: string, beat: Omit<Beat, 'at'> & { at?: string }): void {
    appendFileSync(join(this.options.work(project), 'ritmo.jsonl'), `${JSON.stringify({ at: new Date().toISOString(), ...beat })}\n`);
  }

  private async live(life: Life): Promise<void> {
    const { project } = life;
    const { day } = this.options.jobs(project);
    // Da dove si era: l'ultima fase che non era una pausa.
    const past = readBeats(this.options.work(project));
    const before = past.findLast(({ phase }) => phase !== 'pausa');
    let asleep = before?.phase === 'sonno' && before.stage !== 'risveglio' ? before : null;
    let because: SleepRule | null = null;
    // Se si era addormentato a lavoro finito, al risveglio non si ricomincia.
    let finished = day === null || (asleep !== null && past.findLast(({ phase, because: why }) => phase === 'sonno' && why !== undefined)?.because === BECAUSE.S1_finished);
    while (!life.stopping) {
      if (!asleep && day) {
        because = await this.day(life, day);
        if (!because) break;
        finished = because === 'S1_finished';
      }
      const woke = await this.night(life, asleep?.stage ?? null, because);
      if (!woke) break;
      asleep = null;
      because = null;
      if (finished) return this.beat(project, { phase: 'riposo', because: day ? 'per continuare serve un mandato nuovo' : 'niente altro da sognare' });
    }
    if (life.stopping) this.beat(project, { phase: 'pausa', ...life.stopping });
  }

  /** Crea finché è ora di dormire. `null` se è stata messa in pausa. */
  private async day(life: Life, command: string[]): Promise<SleepRule | null> {
    const { project } = life;
    const { work, measure, habits, look } = this.options;
    this.beat(project, { phase: 'veglia' });
    let rule: SleepRule | null = null;
    const watch = setInterval(() => {
      const beats = readBeats(work(project));
      const { surprises, stuck } = measure(project);
      const seen = beats.findLast(slept)?.seen ?? 0;
      rule ??= sleepy({ minutes: minutesIn(beats, 'veglia', slept), surprises: surprises - seen, stuck, finished: false, asked: life.asked === 'dormi' }, habits);
      if (rule) { clearInterval(watch); this.halt(life); }
    }, look);
    try {
      const code = await this.run(life, command);
      if (life.stopping) return null;
      return code === 0 ? 'S1_finished' : rule;
    } finally {
      clearInterval(watch);
      if (life.asked === 'dormi') life.asked = null;
    }
  }

  /** Sogna finché è riposato. `false` se è stata messa in pausa. */
  private async night(life: Life, from: Stage | null, why: SleepRule | null): Promise<boolean> {
    const { project } = life;
    const { work, measure, habits, jobs, remember, dreamed } = this.options;
    const memory = remember(project);
    let because: string | undefined = why ? BECAUSE[why] : undefined;
    let rule: WakeRule | null = null;
    let skip = from;
    while (!rule) {
      const { known, surprises } = measure(project);
      for (const { stage, command } of jobs(project).night) {
        if (skip && skip !== stage) continue;
        skip = null;
        this.beat(project, { phase: 'sonno', stage, seen: surprises, ...(because ? { because } : {}) });
        because = undefined;
        await this.run(life, command);
        if (life.stopping) return false;
        if (life.asked === 'sveglia') break;
      }
      const beats = readBeats(work(project));
      rule = rested({ minutes: minutesIn(beats, 'sonno', awake), day_minutes: minutesIn(beats.slice(0, beats.findLastIndex(awake) + 2), 'veglia', () => false), asked: life.asked === 'sveglia', empty: measure(project).known === known }, habits);
      skip = null;
    }
    life.asked = null;
    this.beat(project, { phase: 'sonno', stage: 'risveglio', seen: measure(project).surprises, because: BECAUSE[rule] });
    appendFileSync(join(work(project), 'risvegli.jsonl'), `${JSON.stringify({ at: new Date().toISOString(), because: BECAUSE[rule], dreamed: dreamed(project, memory) })}\n`);
    return true;
  }

  /** Avvia un comando e aspetta che esca. Un'uscita diversa da finito o in pausa è un errore. */
  private async run(life: Life, [program, ...args]: string[]): Promise<number | null> {
    const child = spawn(program!, args, { stdio: ['ignore', 'ignore', 'pipe', 'ipc'] });
    life.child = child;
    let complaint = '';
    child.stderr!.on('data', (text) => { complaint = `${complaint}${text}`.slice(-2000); });
    if (life.stopping) this.halt(life);
    const code = await new Promise<number | null>((done, wrong) => { child.once('exit', done); child.once('error', wrong); });
    life.child = null;
    const interrupted = life.stopping !== null || life.asked === 'sveglia' || code === PAUSED;
    if (code !== 0 && !interrupted) throw new Error(complaint.trim().split('\n').at(-1) || `uscita ${code}`);
    return code;
  }

  private halt({ child }: Life): void {
    if (!child?.connected) return;
    child.send('pausa', () => {});
    // Chi non risponde si chiude lo stesso: il registro regge anche così (ADR-034).
    const force = setTimeout(() => child.kill(), GRACE_MS);
    child.once('exit', () => clearTimeout(force));
  }
}
