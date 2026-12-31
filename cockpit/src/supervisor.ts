/**
 * Fa vivere un progetto alla volta: sviluppa, impara, si ferma, riprende (ADR-041, ADR-043). Non lavora lui: avvia i
 * comandi che si possono usare anche da soli, li ascolta e li mette in pausa. Se sparisce, si fermano da soli e non si
 * perde niente. Mentre lavora sta attento a chi usa il computer, secondo le sue preferenze.
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { constants, setPriority } from 'node:os';
import { join } from 'node:path';
import { reached, type Step } from '../../method/plan.ts';
import { ASKS, BECAUSE, enough, ripe, type BuildRule, type LearnRule, type Phase } from '../../method/rhythm.ts';
import { handsFor, Manners, type Load } from './load.ts';
import { USUAL, type Preferences } from './preferences.ts';

/** I giri dell'apprendimento, sempre più lontani da ciò che è successo: rivivere, variare, immaginare. Alla fine si racconta. */
export type Stage = 'rivivere' | 'variare' | 'immaginare' | 'risveglio';
/** Fin dove si è già imparato: scoperte viste, fasi finite, e il blocco studiato. */
interface Marks { seen?: number; step?: number; impasse?: string | null }
export interface Beat extends Marks {
  at: string; phase: Phase; stage?: Stage; rule?: LearnRule | BuildRule; because?: string;
  /** Presente se l'ha voluto la persona, o se il computer serviva ad altro. */
  by?: 'persona' | 'carico';
  /** Le domande da cui parte l'apprendimento. */
  asks?: string[];
}
export interface Jobs { /** `null` se il progetto non ha un lavoro di sviluppo. */ day: string[] | null; night: { stage: Stage; command: string[] }[] }
/** `known`: quante cose si sanno, per capire se un giro ha trovato qualcosa. `impasse`: il nome del blocco in cui ci si trova. */
export interface Measures { known: number; surprises: number; impasse: string | null; scores: Record<string, number> }
export interface SupervisorOptions {
  projects: string[];
  work: (project: string) => string;
  /** `hands`: quante cose si possono fare insieme adesso. */
  jobs: (project: string, hands: number) => Jobs;
  measure: (project: string) => Measures;
  plan?: (project: string) => Step[];
  /** Minuti che il mandato concede a ogni apprendimento. */
  budget?: (project: string) => number;
  preferences?: () => Preferences;
  /** Quanto il computer serve ad altri programmi. */
  load?: () => Promise<Load | null>;
  /** Che cosa raccontare di ciò che si è imparato. */
  dreamed?: (project: string, before: unknown) => string[];
  remember?: (project: string) => unknown;
  /** Ultimo segno di vita del lavoro, per sapere quando si è spento il computer. */
  sign?: (project: string) => string | null;
  /** Ogni quanto guardare se è ora di imparare, e ogni quanto sentire il carico, in millisecondi. */
  look?: number;
  listen?: number;
  clock?: () => number;
}
interface Life { project: string; child: ChildProcess | null; asked: 'impara' | 'sviluppa' | null; stopping: { because: string; by?: 'persona' | 'carico' } | null; done: Promise<void> }

const PAUSED = 3;
const GRACE_MS = 15_000;
const MINUTE = 60_000;
/** Se tra due battiti passa più di così, il computer era in sospensione. */
const ASLEEP_MS = 2 * MINUTE;
/** Sotto il normale, non al minimo: chi usa il computer non se ne accorge, e lo studio non resta fermo per ore. */
const YIELDING = constants.priority.PRIORITY_BELOW_NORMAL;
/** Come si chiamavano le fasi prima di ADR-043. */
const OLD: Record<string, Phase> = { veglia: 'sviluppo', sonno: 'apprendimento' };

export function readBeats(work: string): Beat[] {
  const file = join(work, 'ritmo.jsonl');
  return existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter((line) => line.trim() !== '').map((line) => JSON.parse(line) as Beat).map((beat) => ({ ...beat, phase: OLD[beat.phase] ?? beat.phase })) : [];
}

/** Minuti passati in una fase dall'ultimo battito che soddisfa `since`. */
export function minutesIn(beats: Beat[], phase: Phase, since: (beat: Beat) => boolean, now = Date.now()): number {
  const from = beats.findLastIndex(since) + 1;
  return beats.reduce((sum, beat, index) => (index >= from && beat.phase === phase ? sum + (index + 1 < beats.length ? Date.parse(beats[index + 1]!.at) : now) - Date.parse(beat.at) : sum), 0) / MINUTE;
}
const lastLesson = (beats: Beat[]): Marks => beats.findLast(({ seen }) => seen !== undefined) ?? {};

export class Supervisor {
  private readonly options: Required<SupervisorOptions>;
  private life: Life | null = null;
  /** Il progetto fermo perché il computer serve ad altro: riprende da solo. */
  private waiting: string | null = null;
  private manners = new Manners();
  private clock: NodeJS.Timeout | null = null;
  private closed = false;
  /** L'ultimo carico sentito, per chi guarda. */
  heard: Load | null = null;

  constructor(options: SupervisorOptions) {
    this.options = { look: 1000, listen: 15_000, clock: Date.now, dreamed: () => [], remember: () => null, sign: () => null, plan: () => [], budget: () => 120, preferences: () => USUAL, load: async () => null, ...options };
  }

  get working(): string | null {
    return this.life?.project ?? null;
  }

  /** Lo vuole la persona: se era fermo perché il computer serviva ad altro, si lavora lo stesso. */
  resume(project: string): void {
    if (!this.options.projects.includes(project)) throw new Error(`progetto sconosciuto: ${project}`);
    const other = this.life?.project ?? this.waiting;
    if (other !== null && other !== project) throw new Error(`sta già lavorando «${other}»: mettilo in pausa prima`);
    if (this.life) throw new Error('è già al lavoro');
    if (this.waiting) this.manners.insist();
    this.start(project);
  }

  private start(project: string): void {
    this.waiting = null;
    const life: Life = { project, child: null, asked: null, stopping: null, done: Promise.resolve() };
    this.life = life;
    const pulse = this.pulse(project);
    life.done = this.live(life).catch((error: Error) => this.beat(project, { phase: 'pausa', because: `errore: ${error.message}` })).finally(() => { clearInterval(pulse); this.life = null; });
    this.clock ??= setTimeout(() => void this.listen(), this.options.listen);
  }

  async pause(project: string): Promise<void> {
    const why = { because: 'lo hai chiesto tu', by: 'persona' as const };
    const idle = this.waiting === project && this.life === null;
    this.waiting = null;
    if (idle) this.beat(project, { phase: 'pausa', ...why });
    else await this.stop(project, why);
  }

  private async stop(project: string, why: NonNullable<Life['stopping']>): Promise<void> {
    const { life } = this;
    if (life?.project !== project) return;
    // Se ci si sta già fermando per un altro motivo, conta ciò che vuole la persona.
    life.stopping = why.by === 'persona' ? why : life.stopping ?? why;
    this.halt(life);
    await life.done;
  }

  /** Sente se il computer serve ad altri, finché c'è un lavoro da fermare o da riprendere. */
  private async listen(): Promise<void> {
    if (this.options.preferences().pace !== 'libero') {
      this.manners = new Manners();
      this.heard = null;
      if (this.waiting) this.start(this.waiting);
    } else {
      this.heard = await this.options.load();
      const verdict = this.heard && this.manners.hear(this.heard);
      const project = this.life?.project;
      if (verdict === 'cedi' && project) {
        this.waiting = project;
        await this.stop(project, { because: 'il computer serve ad altro', by: 'carico' });
        // Può aver finito proprio mentre lo si fermava, o averlo fermato la persona.
        if (readBeats(this.options.work(project)).at(-1)?.by !== 'carico') this.waiting = null;
      }
      if (verdict === 'riprendi' && this.waiting) this.start(this.waiting);
    }
    this.clock = !this.closed && (this.life || this.waiting) ? setTimeout(() => void this.listen(), this.options.listen) : null;
  }

  learn(project: string): void { this.ask(project, 'impara'); }
  develop(project: string): void { this.ask(project, 'sviluppa'); }

  /** Una preferenza cambiata vale anche per ciò che è già in corso, se il sistema lo permette. */
  tune(): void {
    if (this.life?.child?.pid) this.courtesy(this.life.child.pid);
  }

  /** Chiudere la plancia non è una pausa voluta: alla riapertura si riparte. */
  async close(): Promise<void> {
    this.closed = true;
    if (this.clock) clearTimeout(this.clock);
    this.waiting = null;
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
      if (!this.life) this.start(project);
    }
  }

  private ask(project: string, asked: 'impara' | 'sviluppa'): void {
    if (this.life?.project !== project) throw new Error('adesso non sta lavorando');
    this.life.asked = asked;
    if (asked === 'sviluppa') this.halt(this.life);
  }

  private beat(project: string, beat: Omit<Beat, 'at'> & { at?: string }): void {
    appendFileSync(join(this.options.work(project), 'ritmo.jsonl'), `${JSON.stringify({ at: new Date(this.options.clock()).toISOString(), ...beat })}\n`);
  }

  /** Batte finché si lavora. Un salto dell'orologio è un computer in sospensione: si scrive come pausa, e si riprende da lì. */
  private pulse(project: string): NodeJS.Timeout {
    let seen = this.options.clock();
    return setInterval(() => {
      const [before, now] = [seen, this.options.clock()];
      seen = now;
      if (now - before < ASLEEP_MS) return;
      const last = readBeats(this.options.work(project)).at(-1)!;
      const { at, because: _why, asks: _asks, rule: _rule, ...same } = last;
      this.beat(project, { at: at > new Date(before).toISOString() ? at : new Date(before).toISOString(), phase: 'pausa', because: 'il computer era in sospensione' });
      this.beat(project, same);
    }, this.options.look);
  }

  private async live(life: Life): Promise<void> {
    const { project } = life;
    const { work, jobs, preferences } = this.options;
    const { day } = jobs(project, handsFor(preferences().pace, this.heard));
    // Da dove si era: l'ultima fase che non era una pausa.
    const past = readBeats(work(project));
    const before = past.findLast(({ phase }) => phase !== 'pausa');
    let halfway = before?.phase === 'apprendimento' && before.stage !== 'risveglio' ? before : null;
    let rule: LearnRule | null = null;
    // Se si stava imparando a lavoro finito, dopo non si ricomincia.
    let finished = day === null || (halfway !== null && past.findLast(({ asks }) => asks)?.rule === 'L1_finished');
    while (!life.stopping) {
      if (!halfway && day) {
        const end = await this.develops(life, day);
        if (!end) break;
        ({ rule, finished } = end);
      }
      if ((rule || halfway || !day) && !await this.learns(life, halfway?.stage ?? null, rule)) break;
      [halfway, rule] = [null, null];
      if (finished) return this.beat(project, { phase: 'riposo', because: day ? 'per continuare serve un mandato nuovo' : 'non c’è altro da imparare per ora' });
    }
    if (life.stopping) this.beat(project, { phase: 'pausa', ...life.stopping });
  }

  private marks(project: string): Required<Marks> {
    const { surprises, impasse, scores } = this.options.measure(project);
    return { seen: surprises, step: reached(this.options.plan(project), scores), impasse };
  }

  /** Sviluppa finché c'è qualcosa da imparare o il lavoro è finito. `null` se è stato messo in pausa. */
  private async develops(life: Life, command: string[]): Promise<{ rule: LearnRule | null; finished: boolean } | null> {
    const { project } = life;
    const { work, preferences, look } = this.options;
    this.beat(project, { phase: 'sviluppo' });
    let rule: LearnRule | null = null;
    const why = (finished: boolean): LearnRule | null => {
      const [now, then] = [this.marks(project), lastLesson(readBeats(work(project)))];
      return ripe({ step: now.step > (then.step ?? 0), stuck: now.impasse !== null && now.impasse !== then.impasse, surprises: now.seen - (then.seen ?? 0), finished, asked: life.asked === 'impara' }, preferences().learn);
    };
    const watch = setInterval(() => {
      rule ??= why(false);
      if (rule) { clearInterval(watch); this.halt(life); }
    }, look);
    try {
      const code = await this.run(life, command);
      if (life.stopping) return null;
      return code === 0 ? { rule: why(true), finished: true } : { rule, finished: false };
    } finally {
      clearInterval(watch);
      if (life.asked === 'impara') life.asked = null;
    }
  }

  /** Impara finché trova qualcosa di nuovo. `false` se è stato messo in pausa. */
  private async learns(life: Life, from: Stage | null, why: LearnRule | null): Promise<boolean> {
    const { project } = life;
    const { work, measure, jobs, remember, dreamed, plan, budget, preferences, load } = this.options;
    const memory = remember(project);
    const past = readBeats(work(project));
    const steps = plan(project).slice(lastLesson(past).step ?? 0, why === 'L1_finished' ? undefined : this.marks(project).step).map(({ learn }) => learn);
    // Chi riprende a metà ha già la sua domanda nel registro.
    const asks = from ? past.findLast((beat) => beat.asks)?.asks ?? [] : steps.length > 0 ? steps : [ASKS[why ?? 'L1_asked']];
    let opening: Partial<Beat> = from ? {} : { asks, ...(why ? { rule: why, because: BECAUSE[why] } : {}) };
    let rule: BuildRule | null = null;
    let skip = from;
    while (!rule) {
      const { known } = measure(project);
      const { pace } = preferences();
      const hands = handsFor(pace, pace === 'massimo' ? null : await load());
      if (life.stopping) return false;
      for (const { stage, command } of jobs(project, hands).night) {
        if (skip && skip !== stage) continue;
        skip = null;
        // Più comandi nello stesso giro sono un momento solo: nel registro basta una riga.
        const last = readBeats(work(project)).at(-1);
        if (opening.asks || last?.phase !== 'apprendimento' || last.stage !== stage) this.beat(project, { phase: 'apprendimento', stage, ...this.marks(project), ...opening });
        opening = {};
        await this.run(life, command);
        if (life.stopping) return false;
        if (life.asked === 'sviluppa') break;
      }
      const minutes = minutesIn(readBeats(work(project)), 'apprendimento', ({ phase }) => phase === 'sviluppo' || phase === 'riposo', this.options.clock());
      rule = enough({ minutes, budget: budget(project), asked: life.asked === 'sviluppa', empty: measure(project).known === known });
      skip = null;
    }
    life.asked = null;
    this.beat(project, { phase: 'apprendimento', stage: 'risveglio', ...this.marks(project), rule, because: BECAUSE[rule], ...opening });
    appendFileSync(join(work(project), 'risvegli.jsonl'), `${JSON.stringify({ at: new Date(this.options.clock()).toISOString(), because: BECAUSE[rule], asks, dreamed: dreamed(project, memory) })}\n`);
    return true;
  }

  /** Avvia un comando e aspetta che esca. Un'uscita diversa da finito o in pausa è un errore. */
  private async run(life: Life, [program, ...args]: string[]): Promise<number | null> {
    const child = spawn(program!, args, { stdio: ['ignore', 'ignore', 'pipe', 'ipc'] });
    life.child = child;
    if (child.pid) this.courtesy(child.pid);
    let complaint = '';
    child.stderr!.on('data', (text) => { complaint = `${complaint}${text}`.slice(-2000); });
    if (life.stopping) this.halt(life);
    const code = await new Promise<number | null>((done, wrong) => { child.once('exit', done); child.once('error', wrong); });
    life.child = null;
    const interrupted = life.stopping !== null || life.asked === 'sviluppa' || code === PAUSED;
    if (code !== 0 && !interrupted) throw new Error(complaint.trim().split('\n').at(-1) || `uscita ${code}`);
    return code;
  }

  /** Chi nasce da questo processo eredita la precedenza. Rialzarla può essere vietato: allora vale dal comando dopo. */
  private courtesy(pid: number): void {
    try { setPriority(pid, this.options.preferences().pace === 'massimo' ? constants.priority.PRIORITY_NORMAL : YIELDING); } catch { /* è già finito, o il sistema non lo permette */ }
  }

  private halt({ child }: Life): void {
    if (!child?.connected) return;
    child.send('pausa', () => {});
    // Chi non risponde si chiude lo stesso: il registro regge anche così (ADR-034).
    const force = setTimeout(() => child.kill(), GRACE_MS);
    child.once('exit', () => clearTimeout(force));
  }
}
