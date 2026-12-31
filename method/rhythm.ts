/**
 * Quando si crea e quando si sogna (ADR-042). Non sa che cosa si costruisce.
 * Veglia, sonno, giorno e notte sono analogie: succede tutto nelle ore in cui il computer è acceso, a qualsiasi ora.
 *
 * Non decide l'orologio, decide la stanchezza: ci si addormenta quando il lavoro è finito, quando non si va più avanti,
 * o quando ci sono abbastanza sorprese da capire. La pausa è un'altra cosa: non succede niente, e non conta come sonno.
 */
export type Phase = 'veglia' | 'sonno' | 'pausa' | 'riposo';

/** Valori iniziali, in minuti di lavoro. Si tarano in M4, con una gara tra notti diverse. */
export const HABITS = {
  /** Sotto questo tempo ci si riaddormenta solo se lo chiede la persona o se il lavoro è finito. */
  min_awake: 30,
  /** Il tempo si somma da una sessione all'altra. Due ore, perché il sogno stia dentro una normale sessione al computer. */
  max_awake: 120,
  /** Prove nuove, indicazioni e compiti parcheggiati ancora da capire. */
  surprises: 10,
  /** Un ciclo di sonno si finisce sempre: svegliarsi prima vorrebbe dire buttarlo. */
  cycle: 20,
  /** Quanto sognare, rispetto a quanto si è creato. */
  share: 0.25,
};
export type Habits = typeof HABITS;

export interface Day { minutes: number; surprises: number; /** Si è già cambiato approccio, senza risultati. */ stuck: boolean; finished: boolean; /** Lo ha chiesto la persona. */ asked: boolean }
export interface Night { minutes: number; day_minutes: number; asked: boolean; /** L'ultimo ciclo non ha trovato niente di nuovo. */ empty: boolean }
export type SleepRule = 'S1_asked' | 'S1_finished' | 'S1_stuck' | 'S1_full' | 'S1_tired';
export type WakeRule = 'S2_asked' | 'S2_empty' | 'S2_rested';

/** Perché è ora di dormire, o `null`. */
export function sleepy({ minutes, surprises, stuck, finished, asked }: Day, habits: Habits = HABITS): SleepRule | null {
  if (asked) return 'S1_asked';
  if (finished) return 'S1_finished';
  if (minutes < habits.min_awake) return null;
  if (stuck) return 'S1_stuck';
  if (surprises >= habits.surprises) return 'S1_full';
  return minutes >= habits.max_awake ? 'S1_tired' : null;
}

/** Perché è ora di svegliarsi, o `null`. Si chiede alla fine di ogni ciclo. */
export function rested({ minutes, day_minutes, asked, empty }: Night, habits: Habits = HABITS): WakeRule | null {
  if (asked) return 'S2_asked';
  if (empty) return 'S2_empty';
  return minutes >= Math.max(habits.cycle, day_minutes * habits.share) ? 'S2_rested' : null;
}

export const BECAUSE: Record<SleepRule | WakeRule, string> = {
  S1_asked: 'lo hai chiesto tu', S1_finished: 'il lavoro del giorno è finito', S1_stuck: 'non si andava più avanti', S1_full: 'ci sono abbastanza sorprese da capire', S1_tired: 'creava da molto',
  S2_asked: 'lo hai chiesto tu', S2_empty: 'non c’è più niente da sognare', S2_rested: 'ha dormito abbastanza',
};
