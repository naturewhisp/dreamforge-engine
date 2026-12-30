/**
 * Miglioramento progressivo a scatto unico: una versione nuova sostituisce la precedente solo se
 * è migliore e non perde terreno in nessun aspetto. Vale per un livello, una skill o un prompt.
 */

export interface Evaluation {
  /** Requisiti non rispettati. Una versione bloccata non è mai accettata. */
  blocked_by: string[];
  /** Voti da 0 a 1. */
  aspects: Record<string, number>;
  total: number;
}

export type JudgementRule = 'Q1_improved' | 'Q2_blocked' | 'Q3_regression' | 'Q4_no_gain';
export interface Judgement { accepted: boolean; rule: JudgementRule }

/**
 * Perdita ammessa in un aspetto rispetto al suo massimo storico. Era 0,02: con 0,10 i livelli vengono meglio 6 volte
 * su 7, e nessun aspetto ci perde in media più di un centesimo (ADR-033, `benchmarks/method/races.jsonl`).
 */
export const REGRESSION_TOLERANCE = 0.1;
/** Guadagno minimo sul totale: sotto questa soglia è rumore. */
export const MIN_GAIN = 0.003;

/** Guadagno richiesto. Chi corregge un difetto non deve alzare il voto: basta non perdere terreno. */
export interface JudgeOptions {
  gain?: number;
  /** Quanto terreno si può perdere in un aspetto. */
  tolerance?: number;
}

/** `best` contiene il massimo raggiunto finora in ogni aspetto. */
export function judge(champion: Evaluation, candidate: Evaluation, best: Record<string, number>, { gain = MIN_GAIN, tolerance = REGRESSION_TOLERANCE }: JudgeOptions = {}): Judgement {
  if (candidate.blocked_by.length > 0) return { accepted: false, rule: 'Q2_blocked' };
  if (champion.blocked_by.length > 0) return { accepted: true, rule: 'Q1_improved' };
  const regressed = Object.entries(best).some(([aspect, value]) => (candidate.aspects[aspect] ?? 0) < value - tolerance);
  if (regressed) return { accepted: false, rule: 'Q3_regression' };
  return candidate.total >= champion.total + gain ? { accepted: true, rule: 'Q1_improved' } : { accepted: false, rule: 'Q4_no_gain' };
}

export interface ImproveStep<E extends Evaluation> extends Judgement {
  iteration: number;
  focus: string;
  candidate: E;
  champion: E;
}

export interface ImproveOptions<T, E extends Evaluation> {
  initial: T;
  evaluate: (value: T) => E;
  /** Propone una variante, concentrandosi sull'aspetto indicato. */
  propose: (champion: T, context: { focus: string; iteration: number; evaluation: E }) => T;
  maxIterations: number;
  /** Proposte respinte di fila dopo le quali ci si ferma. */
  patience: number;
  /** Si cambia solo per mettere alla prova la regola (ADR-033). */
  tolerance?: number;
  onStep?: (step: ImproveStep<E>) => void;
}

export interface ImproveResult<T, E extends Evaluation> {
  champion: T;
  evaluation: E;
  /** Tutte le versioni accettate, dalla prima all'ultima. */
  versions: { iteration: number; value: T; evaluation: E }[];
  history: ImproveStep<E>[];
  stopped: 'plateau' | 'budget';
}

export function improve<T, E extends Evaluation = Evaluation>({ initial, evaluate, propose, maxIterations, patience, tolerance = REGRESSION_TOLERANCE, onStep }: ImproveOptions<T, E>): ImproveResult<T, E> {
  let champion = initial;
  let evaluation = evaluate(initial);
  const best: Record<string, number> = { ...evaluation.aspects };
  const versions = [{ iteration: 0, value: champion, evaluation }];
  const history: ImproveStep<E>[] = [];
  let rejected = 0;
  for (let iteration = 1; iteration <= maxIterations; iteration++) {
    // Dopo ogni rifiuto si passa all'aspetto debole successivo, per non insistere su un vicolo cieco.
    const ranking = Object.entries(evaluation.aspects).sort(([, a], [, b]) => a - b).filter(([, value], index) => index === 0 || value < 1);
    const focus = ranking[rejected % ranking.length]![0];
    const value = propose(champion, { focus, iteration, evaluation });
    const candidate = evaluate(value);
    const judgement = judge(evaluation, candidate, best, { tolerance });
    if (judgement.accepted) {
      [champion, evaluation, rejected] = [value, candidate, 0];
      for (const [aspect, score] of Object.entries(candidate.aspects)) best[aspect] = Math.max(best[aspect] ?? 0, score);
      versions.push({ iteration, value, evaluation });
    } else rejected++;
    const step: ImproveStep<E> = { iteration, focus, ...judgement, candidate, champion: evaluation };
    history.push(step);
    onStep?.(step);
    if (rejected >= patience) return { champion, evaluation, versions, history, stopped: 'plateau' };
  }
  return { champion, evaluation, versions, history, stopped: 'budget' };
}
