/**
 * La retrospettiva: che cosa insegna il lavoro fatto dall'ultima volta che ci si è fermati (ADR-043).
 * Uso: `node agent-runtime/src/retrospect.ts --out <cartella di lavoro> [--trials 60]`.
 *
 * Non chiede niente a un modello: conta ciò che è nel registro e rimisura da capo. Scrive in `lezioni.jsonl`, una riga per
 * volta che si impara. Sono osservazioni su **questo** lavoro: per diventare una regola del progetto devono passare
 * dall'esame di tutte le altre (docs/10).
 */
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { evaluateLevel, type Level } from '@dreamforge/engine-web';
import { onPause } from '../../method/pause.ts';
import { reduce, type KernelEvent, type RunState } from './kernel/state.ts';
import { Store } from './kernel/store.ts';

export interface Row { seq: number; event: KernelEvent }
export interface Lesson { about: 'fatica' | 'scambio' | 'scarti' | 'misura'; says: string }
export interface Review { run_id?: string; upto: number; lessons: Lesson[] }

/** Gli aspetti dei giochi di livelli, in parole. */
export const ASPECTS: Record<string, string> = { difficulty: 'la difficoltà', variety: 'la varietà', pacing: 'il ritmo', exploration: 'le deviazioni', readability: 'la leggibilità' };
const REASONS: Record<string, string> = { Q4_no_gain: 'non miglioravano il voto', Q3_regression: 'peggioravano troppo un altro aspetto', R3_hard_fail: 'il livello non si poteva finire o aveva un errore grave', R2_cycle: 'erano identici a uno già provato', R1_invalid: 'non erano modifiche valide', R5_revise: 'il Critic ha chiesto di rivederli' };
/** Sotto questi punti uno scambio tra aspetti non si racconta. */
const WORTH = 0.03;
const name = (aspect: string) => ASPECTS[aspect] ?? aspect;
const points = (value: number) => Math.round(value * 1000) / 10;
const said = (value: number) => points(value).toLocaleString('it', { maximumFractionDigits: 1 });
const made = (versions: number) => (versions === 0 ? 'senza una versione nuova' : `per ${versions} ${versions === 1 ? 'versione nuova' : 'versioni nuove'}`);
const top = <K>(counts: Map<K, number>): [K, number] | undefined => [...counts].sort(([, a], [, b]) => b - a)[0];

/** `fresh` rimisura una versione con errori simulati mai usati prima, o `null` se non si può. `null` se non è successo niente. */
export function lookBack(rows: Row[], from: number, fresh: (level_hash: string) => number | null): Review | null {
  const focus = new Map<string, string>();
  const task = new Map<string, string>();
  const effort = new Map<string, { tries: number; versions: number }>();
  const lost = new Map<string, number>();
  const reasons = new Map<string, number>();
  let [tries, first, last]: [number, { hash: string; total: number } | null, { hash: string; total: number } | null] = [0, null, null];
  let aspects: Record<string, number> = {};
  for (const { seq, event } of rows) {
    const recent = seq > from;
    if (event.type === 'task_queued') focus.set(event.task.task_id, event.task.focus);
    if (event.type === 'attempt_proposed') {
      task.set(event.attempt_id, event.task_id);
      if (!recent) continue;
      first ??= last;
      tries++;
      const about = focus.get(event.task_id)!;
      const known = effort.get(about) ?? { tries: 0, versions: 0 };
      effort.set(about, { ...known, tries: known.tries + 1 });
    }
    if (event.type === 'attempt_closed' && recent && event.outcome === 'rejected') reasons.set(event.rule, (reasons.get(event.rule) ?? 0) + 1);
    if (event.type !== 'run_started' && event.type !== 'level_updated') continue;
    const now = event.evaluation.aspects as unknown as Record<string, number>;
    if (event.type === 'level_updated' && recent) {
      const about = focus.get(task.get(event.attempt_id)!)!;
      const known = effort.get(about);
      if (known) known.versions++;
      for (const [aspect, value] of Object.entries(now)) if (aspect !== about && value < aspects[aspect]!) lost.set(`${about} ${aspect}`, (lost.get(`${about} ${aspect}`) ?? 0) + aspects[aspect]! - value);
    }
    aspects = now;
    last = { hash: event.level_hash, total: event.evaluation.total };
  }
  if (tries === 0) return null;

  const lessons: Lesson[] = [];
  const costs = [...effort].map(([about, { tries: n, versions }]) => ({ about, n, versions, cost: n / Math.max(versions, 0.5) })).sort((a, b) => b.cost - a.cost);
  const [dear, cheap] = [costs[0]!, costs.at(-1)!];
  lessons.push({ about: 'fatica', says: `L’aspetto che è costato di più è ${name(dear.about)}: ${dear.n} tentativi ${made(dear.versions)}.${cheap !== dear ? ` Il meno caro è ${name(cheap.about)}: ${cheap.n} per ${cheap.versions}.` : ''}` });
  const swap = top(lost);
  if (swap && swap[1] >= WORTH) {
    const [gained, paid] = swap[0].split(' ') as [string, string];
    lessons.push({ about: 'scambio', says: `Migliorare ${name(gained)} è costato ${said(swap[1])} punti a un altro aspetto: ${name(paid)}.` });
  }
  const reason = top(reasons);
  const refused = [...reasons.values()].reduce((sum, n) => sum + n, 0);
  // Pochi scarti non dicono niente: ogni prova utile ne lascia qualcuno.
  if (reason && refused >= tries / 4) lessons.push({ about: 'scarti', says: `Scartati ${refused} tentativi su ${tries}. Il motivo più comune (${reason[1]}): ${REASONS[reason[0]] ?? reason[0]}.` });
  if (first && last && first.hash !== last.hash) {
    const [before, after] = [fresh(first.hash), fresh(last.hash)];
    if (before !== null && after !== null) {
      const [real, seemed] = [after - before, last.total - first.total];
      lessons.push({ about: 'misura', says: `Rimisurando da capo la prima e l’ultima versione il guadagno è di ${said(real)} punti, durante il lavoro sembrava di ${said(seemed)}. ${real >= seemed / 2 ? 'È vero.' : 'Più di metà era fortuna.'}` });
    }
  }
  return { upto: rows.at(-1)!.seq, lessons };
}

if (process.argv[1]?.endsWith('retrospect.ts')) {
  const { values } = parseArgs({ options: { out: { type: 'string' }, trials: { type: 'string', default: '60' } } });
  if (!values.out || !existsSync(join(values.out, 'studio.sqlite'))) { console.error('indica --out, la cartella di un lavoro già cominciato'); process.exit(2); }
  // Finché non si scrive l'ultima riga non è successo niente: ci si può fermare in qualunque momento.
  onPause(() => process.exit(3));
  const file = join(values.out, 'lezioni.jsonl');
  const known = existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter((line) => line.trim() !== '').map((line) => JSON.parse(line) as Review) : [];
  const store = new Store(join(values.out, 'studio.sqlite'));
  const run_id = store.runs().at(-1)!.run_id;
  const rows = (store.db.prepare('SELECT seq, type, payload_json FROM events WHERE run_id = ? ORDER BY seq').all(run_id) as { seq: number; type: string; payload_json: string }[])
    .map(({ seq, type, payload_json }): Row => ({ seq, event: { type, ...JSON.parse(payload_json) } as KernelEvent }));
  const state = rows.reduce<RunState | null>((before, { event }) => reduce(before, event), null)!;
  const measured = (hash: string): number => {
    const level: Level = store.level(hash);
    return evaluateLevel(level, state.concept, { seed: 99, trials: Number(values.trials), maxEntities: state.mandate.limits.max_entities_per_scene }).total;
  };
  const review = lookBack(rows, known.findLast((one) => one.run_id === run_id)?.upto ?? 0, measured);
  store.close();
  if (review) appendFileSync(file, `${JSON.stringify({ at: new Date().toISOString(), run_id, ...review })}\n`);
  console.log(review ? review.lessons.map(({ says }) => says).join('\n') : 'Dall’ultima volta non è successo niente.');
}
