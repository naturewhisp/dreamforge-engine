/**
 * Quando si sviluppa e quando si impara (ADR-042, corretta da ADR-043). Non sa che cosa si costruisce.
 *
 * «Giorno» e «notte», «veglia» e «sogno» sono le analogie da cui nasce: il giorno è lo sviluppo, la notte è l'apprendimento.
 * Non c'entra l'orologio, e nemmeno quanto tempo è passato: ci si ferma a imparare quando c'è qualcosa da imparare.
 */
export type Phase = 'sviluppo' | 'apprendimento' | 'pausa' | 'riposo';
/** Quando preferisce che si impari chi usa il computer. */
export type When = 'fasi' | 'fine' | 'chiesto';

/** Quante scoperte nuove bastano per fermarsi anche a metà di una fase. Valore iniziale: si tara in M4. */
export const PLENTY = 10;

export interface Day {
  /** È finita una fase del piano da cui non si è ancora imparato. */
  step: boolean;
  /** Ci si è bloccati, e non è un blocco già studiato. */
  stuck: boolean;
  /** Prove, indicazioni e compiti messi da parte dopo l'ultima volta che si è imparato. */
  surprises: number;
  finished: boolean;
  /** Lo ha chiesto la persona. */
  asked: boolean;
}
export interface Lesson { minutes: number; /** Minuti concessi dal mandato. */ budget: number; asked: boolean; /** L'ultimo giro non ha trovato niente di nuovo. */ empty: boolean }
export type LearnRule = 'L1_asked' | 'L1_finished' | 'L1_step' | 'L1_stuck' | 'L1_full';
export type BuildRule = 'L2_asked' | 'L2_empty' | 'L2_budget';

/** Perché è ora di imparare, o `null` se conviene continuare a sviluppare. */
export function ripe({ step, stuck, surprises, finished, asked }: Day, when: When = 'fasi'): LearnRule | null {
  if (asked) return 'L1_asked';
  if (when === 'chiesto') return null;
  if (finished) return 'L1_finished';
  if (when === 'fine') return null;
  if (step) return 'L1_step';
  if (stuck) return 'L1_stuck';
  return surprises >= PLENTY ? 'L1_full' : null;
}

/** Perché è ora di tornare a sviluppare, o `null`. Si chiede alla fine di ogni giro. */
export function enough({ minutes, budget, asked, empty }: Lesson): BuildRule | null {
  if (asked) return 'L2_asked';
  if (empty) return 'L2_empty';
  return minutes >= budget ? 'L2_budget' : null;
}

export const BECAUSE: Record<LearnRule | BuildRule, string> = {
  L1_asked: 'lo hai chiesto tu', L1_finished: 'il lavoro è finito', L1_step: 'è finita una fase', L1_stuck: 'ci si era bloccati', L1_full: 'ci sono molte scoperte da capire',
  L2_asked: 'lo hai chiesto tu', L2_empty: 'non c’è altro da imparare per ora', L2_budget: 'è finito il tempo che il mandato concede',
};
/** Da che domanda si parte, quando il piano non ne dà una. */
export const ASKS: Record<LearnRule, string> = {
  L1_asked: 'Che cosa è successo che non ci si aspettava?', L1_finished: 'Che cosa rifaremmo uguale, e che cosa no?', L1_step: 'Che cosa ha fatto finire questa fase?',
  L1_stuck: 'Perché le ultime prove non hanno migliorato niente?', L1_full: 'Che cosa hanno in comune le ultime scoperte?',
};
