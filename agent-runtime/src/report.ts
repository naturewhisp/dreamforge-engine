/** Il resoconto di un'esecuzione, ricavato dal registro. È ciò che legge la persona a lavoro finito. */
import { evaluateLevel, type Level, type Scorecard } from '@dreamforge/engine-web';
import { NO_RULES, type Rules } from '../../method/rules.ts';
import type { RunState } from './kernel/state.ts';
import type { Store } from './kernel/store.ts';
import { levelMeasures } from './project_rules.ts';

const ENDINGS: Record<string, string> = {
  completed: 'obiettivo raggiunto', budget: 'budget finito', unreachable: 'nessun altro miglioramento trovato', stopped: 'fermata dalla persona', error: 'errore',
};
const ASPECTS: Record<string, string> = { difficulty: 'Difficoltà', variety: 'Varietà', pacing: 'Ritmo', exploration: 'Deviazioni', readability: 'Leggibilità' };
const STATUSES: Record<string, string> = { accepted: 'accettati', accepted_with_reservations: 'accettati con riserva', parked: 'parcheggiati', aborted: 'interrotti', queued: 'mai iniziati', open: 'aperti' };
const LISTED = 8;
const score = (value: number): string => String(Math.round(value * 100));

/** Rimisura con altri errori simulati e più prove: il voto del ciclo premia anche i colpi di fortuna. */
export const remeasure = (level: Level, { concept, mandate }: RunState): Scorecard =>
  evaluateLevel(level, concept, { seed: 99, trials: 60, maxEntities: mandate.limits.max_entities_per_scene });

export function report(store: Store, runId: string, state: RunState, final: Scorecard, rules: Rules = NO_RULES): string {
  const rows = (sql: string) => store.db.prepare(sql).all(runId) as Record<string, string | number>[];
  const byRule = rows("SELECT rule_id, count(*) AS n FROM decisions WHERE run_id = ? AND rule_id IS NOT NULL GROUP BY rule_id ORDER BY rule_id");
  const byStatus = rows('SELECT status, count(*) AS n FROM tasks WHERE run_id = ? GROUP BY status ORDER BY status');
  const strategic = rows("SELECT outcome, subject, rationale FROM decisions WHERE run_id = ? AND class = 'strategic' ORDER BY seq");
  const last = rows('SELECT seq, rationale FROM decisions WHERE run_id = ? ORDER BY seq DESC LIMIT 1')[0];
  const first = state.versions[0]!;
  const unmet = final.playtest?.completable ? rules.unmet(levelMeasures(final.playtest)) : [];
  return [
    `# ${state.concept.title}: resoconto di ${runId}`, '',
    `**Missione:** ${state.mandate.mission}`, '',
    `**Esito:** ${ENDINGS[state.ended ?? 'error']}. ${last?.rationale ?? ''}.`, '',
    `**Voto:** da ${score(first.total)} a ${score(final.total)} su 100, rimisurato. Durante il lavoro risultava ${score(state.evaluation.total)}.`, '',
    `**Lavoro:** ${state.counts.attempts} tentativi, ${state.versions.length - 1} versioni nuove. Compiti: ${byStatus.map(({ status, n }) => `${n} ${STATUSES[String(status)] ?? status}`).join(', ')}.`, '',
    '| Aspetto | Voto |', '|---|---:|', ...Object.entries(final.aspects).map(([aspect, value]) => `| ${ASPECTS[aspect] ?? aspect} | ${score(value)} |`), '',
    'La difficoltà è stimata dal giocatore simulato, che non sa ancora dove cadono le persone: `npm run method` dice a che punto siamo.', '',
    ...(rules.list.length > 0 ? [`Regole del progetto: ${rules.list.length}. ${unmet.length > 0 ? 'Non rispettate:' : 'Nessuna di quelle misurabili è violata.'}`, '', ...(unmet.length > 0 ? [...unmet.map((text) => `- ${text}`), ''] : [])] : []),
    '| Regola | Volte |', '|---|---:|', ...byRule.map(({ rule_id, n }) => `| \`${rule_id}\` | ${n} |`), '',
    ...(strategic.length > 0 ? ['Cambi di approccio:', '', ...strategic.map(({ rationale }) => `- ${rationale}`), ''] : []),
    ...(state.parked.length > 0 ? [`Compiti parcheggiati, da studiare: ${state.parked.slice(0, LISTED).join(', ')}${state.parked.length > LISTED ? ` e altri ${state.parked.length - LISTED}` : ''}.`, ''] : []),
  ].join('\n');
}
