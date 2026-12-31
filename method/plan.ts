/**
 * Il piano di un progetto: le fasi in cui si sviluppa e che cosa si vuole imparare da ciascuna (ADR-043).
 *
 * Sta in `plan.json` ed è del progetto: qui non si sa che cosa si costruisce. Una fase finisce quando una misura
 * raggiunge il suo valore, non quando è passato del tempo. Alla fine di ogni fase ci si ferma a imparare, partendo da una
 * domanda decisa **prima**: chi la sceglie dopo aver visto i risultati trova sempre una risposta comoda.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export interface Step {
  name: string;
  /** Che cosa deve essere vero alla fine. */
  aim: string;
  /** Quando è finita. Solo l'ultima fase può non averlo: allora la giudica una persona. */
  until?: { measure: string; min: number };
  /** La domanda da portare nell'apprendimento. */
  learn: string;
}

export function checkPlan(steps: Step[]): string[] {
  const problems: string[] = [];
  const highest = new Map<string, number>();
  const names = new Set<string>();
  steps.forEach((step, index) => {
    const { name, until, learn } = step;
    for (const field of ['name', 'aim', 'learn'] as const) if (!step[field]?.trim()) problems.push(`${name ?? `fase ${index + 1}`}: manca «${field}»`);
    if (names.has(name)) problems.push(`due fasi si chiamano «${name}»`);
    names.add(name);
    if (learn && !learn.trim().endsWith('?')) problems.push(`${name}: ciò che si vuole imparare va scritto come una domanda`);
    if (!until) {
      if (index < steps.length - 1) problems.push(`${name}: solo l’ultima fase può non avere una misura`);
      return;
    }
    if (!until.measure || !Number.isFinite(until.min)) problems.push(`${name}: «until» vuole una misura e un numero`);
    else if (until.min <= (highest.get(until.measure) ?? -Infinity)) problems.push(`${name}: con «${until.measure}» a ${until.min} sarebbe già finita prima di cominciare`);
    highest.set(until.measure, Math.max(until.min, highest.get(until.measure) ?? -Infinity));
  });
  return problems;
}

/** Le fasi di un progetto. Nessuna se non ha un piano: allora si impara agli intoppi, alle scoperte e alla fine. */
export function openPlan(folder: string): Step[] {
  const file = join(folder, 'plan.json');
  if (!existsSync(file)) return [];
  const { steps } = JSON.parse(readFileSync(file, 'utf8')) as { steps: Step[] };
  const problems = checkPlan(steps);
  if (problems.length > 0) throw new Error(`${file} non va bene:\n${problems.join('\n')}`);
  return steps;
}

/** Quante fasi sono finite, in ordine: una fase più avanti non conta finché manca quella prima. */
export function reached(steps: Step[], scores: Record<string, number>): number {
  const open = steps.findIndex(({ until }) => !until || !((scores[until.measure] ?? -Infinity) >= until.min));
  return open === -1 ? steps.length : open;
}
