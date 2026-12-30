/**
 * Scommesse contro la risposta banale: il modo in cui il metodo controlla i propri strumenti mentre li usa (ADR-033).
 * Qui non si sa che cosa si sta costruendo, e non si deve sapere (ADR-035).
 *
 * Ogni strumento parte con un capitale di 1 e a ogni dato lo punta. Se ha ragione la risposta banale, il capitale in
 * media non cresce: quindi arrivare a 20 per caso succede al massimo una volta su venti, **anche guardando dopo ogni
 * dato** e fermandosi quando si vuole. Con le statistiche solite non è così: chi guarda spesso trova qualcosa per forza.
 * La stessa scommessa al contrario dice quando uno strumento va smentito [F51].
 */

/** Quanto deve crescere il capitale per decidere. Non lo cambia l'autodiagnosi: è l'esame, non un parametro. */
export const DECISIVE = 20;

/** Quota di dubbio: anche chi è sicurissimo punta un decimo sulla risposta banale, così un dato solo non decide. */
const DOUBT = 0.1;

/**
 * Lo strumento dice **dove** succederà qualcosa, con un peso per ogni posto; la risposta banale è «dappertutto uguale».
 * `places` sono i posti in cui è successo, nell'ordine, una volta sola ciascuno: ripetersi può essere un errore solo.
 */
export function placesBet(claim: number[], places: number[]): number {
  const left = new Set(claim.keys());
  let capital = 1;
  for (const place of places) {
    const total = [...left].reduce((sum, index) => sum + claim[index]!, 0);
    const believed = total > 0 ? claim[place]! / total : 1 / left.size;
    capital *= ((1 - DOUBT) * believed + DOUBT / left.size) * left.size;
    left.delete(place);
  }
  return capital;
}

/** Quanto si crede a un ordine quasi giusto: ogni coppia scambiata dimezza la puntata. */
const SWAP = 0.5;
const TIES = 500;

/**
 * Lo strumento mette in ordine delle cose; la risposta banale è un ordine a caso. I voti pari si sciolgono in tutti i
 * modi possibili e si fa la media: chi non si sbilancia non guadagna e non perde.
 */
export function orderBet(guess: number[], votes: number[]): number {
  let state = 1;
  const random = () => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state / 2 ** 32; };
  const once = (breakGuess: number[], breakVotes: number[]): number => {
    const order = [...guess.keys()].sort((a, b) => guess[a]! - guess[b]! || breakGuess[a]! - breakGuess[b]!);
    let capital = 1;
    order.forEach((item, position) => {
      const swapped = order.slice(0, position).filter((other) => votes[other]! > votes[item]! || (votes[other] === votes[item] && breakVotes[other]! > breakVotes[item]!)).length;
      const weights = (1 - SWAP ** (position + 1)) / (1 - SWAP);
      capital *= (SWAP ** swapped / weights) * (position + 1);
    });
    return capital;
  };
  const tied = (values: number[]) => new Set(values).size < values.length;
  const none = guess.map(() => 0);
  if (!tied(guess) && !tied(votes)) return once(none, none);
  if (guess.length <= 4) {
    const ways = orders(guess.length);
    return average(ways.flatMap((a) => ways.map((b) => once(a, b))));
  }
  return average(Array.from({ length: TIES }, () => once(guess.map(random), guess.map(random))));
}
const orders = (size: number): number[][] => (size <= 1 ? [[0]] : orders(size - 1).flatMap((rest) => Array.from({ length: size }, (_, at) => [...rest.slice(0, at), size - 1, ...rest.slice(at)])));
const average = (values: number[]): number => values.reduce((sum, value) => sum + value, 0) / values.length;

/** Lo strumento ci azzecca più, o meno, spesso di `threshold`? */
export function rateBet(success: boolean, threshold: number, side: 'sopra' | 'sotto'): number {
  const believed = side === 'sopra' ? (1 + threshold) / 2 : threshold / 2;
  return success ? believed / threshold : (1 - believed) / (1 - threshold);
}

/**
 * Confronto tra due modi di fare la stessa cosa. La risposta banale: vantaggi e svantaggi si equivalgono.
 *
 * Quanto è grande una differenza lo dicono quelle viste prima, quindi va bene qualunque unità: punti, secondi, euro. La
 * prima volta non si sa ancora e si punta solo sul segno. Usare soltanto il passato è ciò che tiene valida la scommessa.
 */
export class Comparison {
  private squares = 0;
  private count = 0;

  add(difference: number): { bet: number; against: number } {
    const usual = this.count === 0 ? null : Math.sqrt(this.squares / this.count);
    const lean = usual === null ? 0.5 * Math.sign(difference) : usual === 0 ? 0 : Math.tanh(difference / usual);
    this.squares += difference ** 2;
    this.count++;
    return { bet: 1 + lean, against: 1 - lean };
  }
}

/** Lo strumento dà una probabilità a un fatto; la risposta banale è la frequenza solita. */
export function probabilityBet(said: number, usual: number, happened: boolean): number {
  const believed = (1 - DOUBT) * said + DOUBT * usual;
  return happened ? believed / usual : (1 - believed) / (1 - usual);
}

export type Verdict = 'in prova' | 'convalidato' | 'smentito' | 'peggiorato';
export const state = (capital: number): Verdict => (capital >= DECISIVE ? 'convalidato' : capital <= 1 / DECISIVE ? 'smentito' : 'in prova');

/**
 * Segue una versione di uno strumento nel tempo. Finché è in prova contano tutti i dati. Chi è convalidato resta sotto
 * osservazione, ripartendo ogni volta che conviene: così una lunga storia buona non nasconde un peggioramento [F52].
 *
 * Chi è smentito resta smentito: aspettando abbastanza, un colpo di fortuna arriva a tutti. Si corregge, e la versione
 * nuova ricomincia da 1. A ogni versione l'asticella sale con il quadrato, così provare tante correzioni non diventa un
 * modo per passare l'esame a caso: il rischio complessivo resta sotto uno su dodici, per quante se ne provino.
 */
export class Watch {
  state: Verdict = 'in prova';
  /** Capitale di chi crede allo strumento, e di chi crede alla risposta banale. */
  capital = 1;
  rival = 1;
  private readonly gains: number[] = [];
  private readonly goal: number;

  constructor(version = 1) {
    this.goal = DECISIVE * version ** 2;
  }

  add(bet: number, against: number): this {
    this.gains.push(Math.log(bet));
    this.capital *= bet;
    this.rival = (this.state === 'convalidato' ? Math.max(1, this.rival) : this.rival) * against;
    if (this.state === 'in prova' && this.capital >= this.goal) [this.state, this.rival] = ['convalidato', 1];
    else if (this.rival >= DECISIVE && (this.state === 'in prova' || this.state === 'convalidato')) this.state = this.state === 'in prova' ? 'smentito' : 'peggiorato';
    return this;
  }

  get count(): number { return this.gains.length; }

  /** Quanti altri dati servono, se va avanti come finora. `null` se è già deciso o se non si muove. */
  get left(): number | null {
    if (this.state !== 'in prova' || this.count === 0) return null;
    const pace = this.gains.reduce((sum, gain) => sum + gain, 0) / this.count;
    const way = pace > 0 ? Math.log(this.goal / this.capital) : Math.log(DECISIVE / this.rival);
    return Math.abs(pace) < 0.02 ? null : Math.max(1, Math.ceil(way / Math.abs(pace)));
  }
}
