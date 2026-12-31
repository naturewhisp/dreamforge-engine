/** Come vuole che si lavori chi usa il computer. Sta fuori dal repository: vale per questo computer, non per il progetto. */
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import type { When } from '../../method/rhythm.ts';

/** `cede`: lavora sempre, ma dà la precedenza agli altri programmi. `libero`: si ferma se il computer serve ad altro. */
export type Pace = 'cede' | 'libero' | 'massimo';
export interface Preferences { pace: Pace; learn: When }

export const USUAL: Preferences = { pace: 'cede', learn: 'fasi' };
const CHOICES: { [Name in keyof Preferences]: readonly Preferences[Name][] } = { pace: ['cede', 'libero', 'massimo'], learn: ['fasi', 'fine', 'chiesto'] };
const valid = <Name extends keyof Preferences>(name: Name, value: unknown): value is Preferences[Name] => (CHOICES[name] as readonly unknown[]).includes(value);

/** Un file rovinato non ferma niente: si torna ai valori di sempre. */
export function readPreferences(file: string): Preferences {
  if (!existsSync(file)) return USUAL;
  try {
    const saved = JSON.parse(readFileSync(file, 'utf8')) as Partial<Preferences>;
    return { pace: valid('pace', saved.pace) ? saved.pace : USUAL.pace, learn: valid('learn', saved.learn) ? saved.learn : USUAL.learn };
  } catch {
    return USUAL;
  }
}

export function prefer(file: string, { pace, learn }: { pace?: unknown; learn?: unknown }): Preferences {
  for (const [name, value] of [['pace', pace], ['learn', learn]] as const) if (value !== undefined && !valid(name, value)) throw new Error(`preferenza sconosciuta: ${String(value).slice(0, 40)}`);
  const next = { ...readPreferences(file), ...(pace === undefined ? {} : { pace: pace as Pace }), ...(learn === undefined ? {} : { learn: learn as When }) };
  writeFileSync(`${file}.nuovo`, `${JSON.stringify(next)}\n`);
  renameSync(`${file}.nuovo`, file);
  return next;
}
