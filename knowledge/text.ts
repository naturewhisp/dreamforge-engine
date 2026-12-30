/** Come si raccontano i risultati, uguale per la riga di comando e per MCP. */
import type { Hit, Library } from './search.ts';

export const describeHit = ({ id, trail, kind, status, concepts, words, excerpt }: Hit): string =>
  `${id}\n  ${trail.join(' › ')}\n  ${kind}${status ? `, ${status}` : ''} · ${words} parole${concepts.length > 0 ? ` · ${concepts.join(', ')}` : ''}\n  ${excerpt}`;

export const describePage = ({ section, page, pages, text }: NonNullable<ReturnType<Library['read']>>): string =>
  `${section.trail.join(' › ')}\n${section.project}, ${section.path}, riga ${section.line}${section.status ? ` · ${section.status}` : ''}${pages > 1 ? ` · pagina ${page} di ${pages}` : ''}\n\n${text}`;

export const describeOverview = (rows: ReturnType<Library['overview']>, missing: string[]): string =>
  `${rows.map(({ concept, label, projects }) => `${concept} · ${label} · ${Object.entries(projects).map(([name, count]) => `${name} ${count}`).join(', ') || 'mai'}`).join('\n')}${missing.length > 0 ? `\n\nProgetti non trovati sul disco: ${missing.join(', ')}` : ''}`;
