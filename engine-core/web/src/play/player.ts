/**
 * Un giocatore con limiti umani. Non sa a che gioco sta giocando.
 *
 * Vede in ritardo e con qualche errore, si accorge delle cose nuove dopo un po', immagina che cosa succederebbe con
 * alcune mosse, guarda poco avanti, sceglie la migliore e la esegue con la mano che trema. Non conosce il futuro né i
 * piani del gioco. Lo schema viene dalla ricerca di Cymatica sul giocatore simulato (alternativa C).
 *
 * Ogni gioco gli dà tre cose: che cosa si vede, quali mosse esistono, quanto si è contenti di dove si arriva. Il gioco
 * vero decide com'è andata; per pianificare basta un'immaginazione approssimata.
 * Tutto si conta in passi, mai in millisecondi di calcolo: stesso seme, stessa partita, su ogni computer.
 */
export type Move = Record<string, number>;

export interface Game<Truth, Image, Plan> {
  /** Le mani ferme. */
  rest: Move;
  /** È appena successo qualcosa che manda all’aria ogni piano, come perdere una vita: ci si ferma e si guarda. */
  upset(truth: Truth): boolean;
  /** Ciò che c'è da vedere adesso, senza errori. */
  look(truth: Truth): Image;
  /** I nomi delle cose nuove di cui bisogna accorgersi: una minaccia che compare, la prossima meta. */
  sights(truth: Truth): string[];
  /** La stessa immagine vista male: `slip` sono errori normali, `noticed` dice di che cosa ci si è già accorti. */
  blur(image: Image, slip: readonly number[], noticed: (sight: string) => boolean): Image;
  copy(image: Image): Image;
  /** Un passo immaginato: cambia `image`. */
  imagine(image: Image, move: Move): void;
  plans(image: Image): Plan[];
  /** Che cosa si preme quando il piano ha `age` passi. */
  move(plan: Plan, age: number): Move;
  /** Passi che il piano passa solo a guardarsi intorno: non accorciano l'orizzonte. */
  looking(plan: Plan): number;
  /** Vero se è inutile immaginare oltre. */
  settled(image: Image, plan: Plan, age: number): boolean;
  /** Quanto costa essere arrivati qui: secondi che mancano alla meta, e rischio corso da 0 a 1. */
  cost(image: Image): { seconds: number; risk: number };
}

/** I limiti di chi gioca. Tempi in passi di gioco. */
export interface Limits {
  /** Da quando una cosa si muove a quando se ne tiene conto. */
  delay: number;
  /** Da quando una cosa compare a quando ci si accorge che c'è. */
  notice: number;
  /** Errore dell'occhio, nell'unità che decide il gioco. */
  eye: number;
  /** Errore della mano: deviazione del momento in cui si preme o si lascia. */
  hand: number;
  /** Quanto avanti si immagina. */
  horizon: number;
  /** Ogni quanto si ripensa. */
  think: number;
  /** Secondi che si è disposti a perdere per non correre un rischio pieno. */
  caution: number;
}

/** Quanto dura un errore dell'occhio prima di cambiare: chi ha valutato male una distanza ci mette un po' a ricredersi. */
const SLIP_TICKS = 45;
const SLIPS = 3;
/** Un piano nuovo deve essere migliore di almeno tanto, in secondi: chi cambia idea di continuo non combina niente. */
const STEADY = 0.08;
/**
 * Se per tanto tempo solo la prudenza trattiene dal guadagnare almeno tanti secondi, si comincia a rischiare di più: chi
 * esita prima o poi si butta. Dove non c'è niente da guadagnare si può restare attenti per sempre.
 */
const PATIENCE = { ticks: 90, progress: 0.3 };

export class Player<Truth, Image, Plan> {
  private readonly game: Game<Truth, Image, Plan>;
  private readonly limits: Limits;
  /** Il ritardo con cui il dito segue la decisione: la mano può così anticipare o tardare. */
  private readonly lag: number;
  private readonly chance: () => number;
  private readonly seen: { image: Image; tick: number }[] = [];
  private readonly since = new Map<string, number>();
  /** Le mosse decise, passo per passo: è ciò che si crede di aver fatto. */
  private readonly meant: Move[] = [];
  private readonly fingers = new Map<string, { value: number; next: { at: number; value: number }[] }>();
  private slip: number[];
  private plan: { plan: Plan; from: number } | null = null;
  private tick = 0;
  private dazed = 0;
  /** Quanto mancava alla meta l'ultima volta che si è andati avanti. */
  private hope = { left: Infinity, tick: 0 };

  constructor(game: Game<Truth, Image, Plan>, limits: Limits, seed: number) {
    [this.game, this.limits] = [game, limits];
    this.lag = Math.ceil(limits.hand * 2);
    this.chance = uniform(seed);
    this.slip = Array.from({ length: SLIPS }, () => normal(this.chance));
  }

  /** Guarda il gioco com'è adesso e dice che cosa si preme in questo passo. */
  act(truth: Truth): Move {
    const { game, limits: { delay, notice, think }, tick } = this;
    if (game.upset(truth)) {
      // Ciò che si era visto prima non vale più, e finché non ci si riprende non si decide niente.
      this.plan = null;
      this.seen.length = 0;
      this.since.clear();
      this.dazed = tick + notice;
      this.hope = { left: Infinity, tick: this.dazed };
    }
    this.seen.push({ image: game.look(truth), tick });
    if (this.seen.length > delay + 1) this.seen.shift();
    const sights = game.sights(truth);
    for (const known of this.since.keys()) if (!sights.includes(known)) this.since.delete(known);
    for (const sight of sights) if (!this.since.has(sight)) this.since.set(sight, tick);
    const keep = Math.exp(-1 / SLIP_TICKS);
    this.slip = this.slip.map((value) => value * keep + normal(this.chance) * Math.sqrt(1 - keep * keep));

    if (tick % think === 0 && tick >= this.dazed) this.decide((sight) => tick - (this.since.get(sight) ?? tick) >= notice);
    const meant = this.plan ? game.move(this.plan.plan, tick - this.plan.from) : game.rest;
    this.press(meant);
    this.meant.push(meant);
    this.tick++;
    return Object.fromEntries([...this.fingers].map(([finger, { value }]) => [finger, value]));
  }

  private decide(noticed: (sight: string) => boolean): void {
    const { game, limits: { eye, horizon, caution, think }, tick } = this;
    const { image, tick: then } = this.seen[0]!;
    // Da ciò che si è visto poco fa si immagina dove si è adesso, con le mosse che si crede di aver fatto.
    const now = game.blur(game.copy(image), this.slip.map((value) => value * eye), noticed);
    for (let at = then; at < tick + this.lag; at++) game.imagine(now, this.meant[at - this.lag] ?? game.rest);
    const daring = 1 + Math.max(0, (tick - this.hope.tick) / PATIENCE.ticks - 1);
    const total = (plan: Plan, from: number): { value: number; seconds: number } => {
      const image = game.copy(now);
      let age = from;
      const far = horizon + Math.max(0, game.looking(plan) - from);
      // Anche stare fermi costa: ogni piano si immagina almeno fino al prossimo ripensamento.
      while (age - from < far && (age - from < think || !game.settled(image, plan, age))) game.imagine(image, game.move(plan, age++));
      const { seconds, risk } = game.cost(image);
      return { value: seconds + (caution * risk) / daring ** 2, seconds };
    };
    let best = this.plan;
    let least = best ? total(best.plan, tick - best.from) : { value: Infinity, seconds: Infinity };
    least.value -= STEADY;
    let tempting = least.seconds;
    for (const plan of game.plans(now)) {
      const result = total(plan, 0);
      tempting = Math.min(tempting, result.seconds);
      if (result.value < least.value) [best, least] = [{ plan, from: tick }, result];
    }
    if (least.seconds < this.hope.left - PATIENCE.progress || least.seconds - tempting < PATIENCE.progress) this.hope = { left: least.seconds, tick };
    this.plan = best;
  }

  /** Ogni dito segue la decisione per conto suo, un po' prima o un po' dopo. */
  private press(meant: Move): void {
    const { tick, lag, limits: { hand } } = this;
    const before = this.meant.at(-1) ?? this.game.rest;
    for (const [name, value] of Object.entries(meant)) {
      const finger = this.fingers.get(name) ?? { value: this.game.rest[name]!, next: [] };
      this.fingers.set(name, finger);
      if (value !== before[name]) {
        const at = tick + Math.max(0, Math.round(lag + Math.max(-2, Math.min(2, normal(this.chance))) * hand));
        // Una decisione più recente non aspetta quella vecchia.
        finger.next = [...finger.next.filter((one) => one.at < at), { at, value }];
      }
      while (finger.next[0] && finger.next[0].at <= tick) finger.value = finger.next.shift()!.value;
    }
  }
}

/** Numeri ripetibili, uguali su ogni computer. */
function uniform(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = Math.imul(state ^ (state >>> 15), state | 1);
    value = (value + Math.imul(value ^ (value >>> 7), value | 61)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 2 ** 32;
  };
}
/** Somma di dodici numeri: quasi normale, e senza logaritmi o seni, che cambiano da un sistema all'altro. */
const normal = (chance: () => number): number => {
  let sum = -6;
  for (let index = 0; index < 12; index++) sum += chance();
  return sum;
};
