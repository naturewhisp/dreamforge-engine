/** La roadmap, letta dal documento che la decide: la plancia non ne tiene una copia. */
export interface Milestone {
  id: string;
  title: string;
  /** `adesso` è la prima ancora aperta. */
  state: 'fatta' | 'adesso' | 'dopo' | 'se serve';
  note: string | null;
  goal: string | null;
  steps: string[];
  exits: string[];
}

/** Via i segni di Markdown: qui serve la frase. */
export const plain = (text: string): string => text.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*`]/g, '').trim();

export function readRoadmap(source: string): Milestone[] {
  const list: (Milestone & { optional: boolean })[] = [];
  let open: (typeof list)[number] | null = null;
  let part: 'steps' | 'exits' | null = null;
  let optional = false;
  for (const line of source.split(/\r?\n/)) {
    const heading = /^(##+) (.*)$/.exec(line);
    if (heading) {
      if (heading[1] === '##') optional = /opzional/i.test(heading[2]!);
      const named = /^(?:\d+\. )?(M\d+[a-z]?): (.*)$/.exec(heading[2]!);
      part = null;
      open = named ? { id: named[1]!, title: named[2]!, state: 'dopo', note: null, goal: null, steps: [], exits: [], optional } : null;
      if (open) list.push(open);
      continue;
    }
    if (!open) continue;
    const field = /^\*\*(Stato|Obiettivo|Condizione|Attività|Criteri)[^*]*\*\*\s*(.*)$/.exec(line);
    if (field) {
      part = field[1] === 'Attività' ? 'steps' : field[1] === 'Criteri' ? 'exits' : null;
      if (field[1] === 'Stato') open.note = plain(field[2]!).replace(/\s*Dettagli in .*$/, '').replace(/\.$/, '');
      if (field[1] === 'Obiettivo' || field[1] === 'Condizione') open.goal = plain(field[2]!);
      continue;
    }
    const entry = /^(?:\d+\.|-) (.*)$/.exec(line);
    if (entry && part) open[part].push(plain(entry[1]!).replace(/;$/, ''));
  }
  // Un capitolo diviso in parti, come M1, si racconta con le sue parti.
  const kept = list.filter(({ id }) => !list.some((other) => other.id !== id && other.id.startsWith(id) && /[a-z]$/.test(other.id)));
  const now = kept.find(({ note, optional: extra }) => note === null && !extra);
  return kept.map(({ optional: extra, ...one }) => ({ ...one, state: one.note !== null ? 'fatta' : one.id === now?.id ? 'adesso' : extra ? 'se serve' : 'dopo' }));
}
