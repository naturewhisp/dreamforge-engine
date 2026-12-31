/**
 * Ciò che la persona dice alla squadra (ADR-040). Le sue parole restano com'erano; ciò che ne nasce si aggiunge sotto.
 * Finché non c'è il Producer, il tipo lo sceglie chi scrive.
 */
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';

export const KINDS = ['decisione', 'osservazione', 'idea', 'domanda'] as const;
export type Kind = (typeof KINDS)[number];
export const STATUSES = ['ricevuta', 'in prova', 'adottata', 'scartata', 'risposta'] as const;
export interface Indication { id: string; at: string; kind: Kind; text: string; status: (typeof STATUSES)[number]; note?: string; followed_at?: string }

const LONGEST = 4000;

export function say(file: string, { kind, text }: { kind: Kind; text: string }, now = new Date()): Indication {
  const words = String(text ?? '').trim();
  if (!KINDS.includes(kind)) throw new Error(`tipo sconosciuto: ${kind}`);
  if (words === '') throw new Error('l’indicazione è vuota');
  if (words.length > LONGEST) throw new Error(`l’indicazione è troppo lunga: al massimo ${LONGEST} caratteri`);
  const indication = { id: `ind_${randomUUID().slice(0, 8)}`, at: now.toISOString(), kind, text: words };
  appendFileSync(file, `${JSON.stringify(indication)}\n`);
  return { ...indication, status: 'ricevuta' };
}

/** Dalla più recente. */
export function fold(file: string): Indication[] {
  if (!existsSync(file)) return [];
  const known = new Map<string, Indication>();
  for (const line of readFileSync(file, 'utf8').split('\n').filter((text) => text.trim() !== '')) {
    const entry = JSON.parse(line) as Partial<Indication> & { id: string; at: string };
    const before = known.get(entry.id);
    if (!before) { if (entry.text && entry.kind) known.set(entry.id, { ...(entry as Indication), status: 'ricevuta' }); continue; }
    if (entry.status) known.set(entry.id, { ...before, status: entry.status, followed_at: entry.at, ...(entry.note ? { note: entry.note } : {}) });
  }
  return [...known.values()].sort((a, b) => b.at.localeCompare(a.at));
}
