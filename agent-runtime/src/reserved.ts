/** I semi dei livelli riservati alla prova con persone: nessuno strumento li usa finché la prova è chiusa (ADR-020). */
import { readFileSync } from 'node:fs';

export interface HumanTrial { trial_id: string; open: boolean; warm_up_seed: number; reserved_seeds: number[] }
export const humanTrial = (): HumanTrial => JSON.parse(readFileSync(new URL('../../benchmarks/human_trial.json', import.meta.url), 'utf8'));

/** Il motivo del rifiuto, o `null` se il seme si può usare. */
export function seedProblem(seed: number, { open, reserved_seeds, trial_id }: HumanTrial = humanTrial()): string | null {
  return !open && reserved_seeds.includes(seed) ? `il seme ${seed} è riservato alla prova ${trial_id}, che è ancora chiusa` : null;
}
