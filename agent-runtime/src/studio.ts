/**
 * Avvia lo studio su un mandato, o riprende un'esecuzione interrotta. I ruoli sono ancora simulati.
 *
 * Uso: `npm run studio -- --concept <file> --mandate <file> --out <cartella> [--starts 1] [--trials 16] [--no-images]
 *      [--rules <file>]`: le regole del progetto; se non si indicano si usa `rules.json` accanto al concept, se c'è
 *      `npm run studio -- ... --finish` chiude per sempre un lavoro in pausa e ne scrive il resoconto
 *      `npm run studio -- ... --accept-changes` riprende anche se regole o misure sono cambiate, rimisurando
 *      `npm run studio -- --replay --out <cartella> [--measure]`
 * Le immagini per il Critic richiedono Chrome o Edge; con `--no-images` se ne fa a meno.
 *
 * Ctrl+C mette in pausa: lo stesso comando riprende da dove si era, anche dopo un blocco o un'interruzione di corrente
 * (ADR-034). In pausa tutto il lavoro sta in `studio.sqlite`: si può copiare su un altro computer e riprendere lì.
 * Uscite: 0 finito, 2 errore d'uso, 3 in pausa.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { parseArgs } from 'node:util';
import { isDeepStrictEqual } from 'node:util';
import { RULES_VERSION, VERIFIER_VERSION, type GameConcept, type Mandate } from '@dreamforge/engine-web';
import { SnapshotRenderer } from '@dreamforge/engine-web/render';
import { compile, LEVEL_AREA } from './blueprint.ts';
import { engineEvaluate } from './kernel/evaluate.ts';
import { Kernel, SetupChanged, type KernelOptions } from './kernel/kernel.ts';
import { Lease } from '../../method/lease.ts';
import { NO_RULES, type Rules } from '../../method/rules.ts';
import { replay } from './kernel/replay.ts';
import { Store } from './kernel/store.ts';
import { MockDesigner } from './mock_designer.ts';
import { photographer } from './photographer.ts';
import { loadProjectRules } from './project_rules.ts';
import { remeasure, report } from './report.ts';
import { seedProblem } from './reserved.ts';
import { mockArchitect, mockCritic, mockDirector, openedImages } from './roles/mock.ts';

const { values } = parseArgs({
  options: {
    concept: { type: 'string' }, mandate: { type: 'string' }, out: { type: 'string' }, starts: { type: 'string', default: '1' }, trials: { type: 'string', default: '16' },
    'no-images': { type: 'boolean', default: false }, replay: { type: 'boolean', default: false }, measure: { type: 'boolean', default: false },
    rules: { type: 'string' }, finish: { type: 'boolean', default: false }, 'accept-changes': { type: 'boolean', default: false },
  },
});
const fail = (message: string): never => {
  console.error(message);
  process.exit(2);
};
const out = values.out ?? fail('indica --out');
mkdirSync(out, { recursive: true });
// Rileggere un registro mentre qualcuno ci lavora non fa danni: il padrone serve solo a chi scrive.
const lease = values.replay ? null : Lease.take(out) ?? fail(`uno studio è già al lavoro in ${out}: aspetta che finisca, o indica un'altra cartella`);
const store = new Store(join(out, 'studio.sqlite'));
const beside = values.concept ? join(dirname(values.concept), 'rules.json') : null;
const rulesFile = values.rules ?? (beside && existsSync(beside) ? beside : null);
let rules: Rules = NO_RULES;
try {
  if (rulesFile) rules = loadProjectRules(rulesFile);
} catch (error) {
  fail((error as Error).message);
}
const evaluate = engineEvaluate({ trials: Number(values.trials), rules });

if (values.replay) {
  let wrong = 0;
  for (const { run_id } of store.runs()) {
    const { events, attempts, differences, state } = replay(store, run_id, values.measure ? evaluate : undefined);
    wrong += differences.length;
    console.log(`${run_id}: ${events} eventi, ${attempts} tentativi, ${differences.length} differenze, livello finale ${state.level_hash.slice(7, 19)}`);
    differences.slice(0, 5).forEach(({ seq, message }) => console.log(`  evento ${seq}: ${message}`));
  }
  process.exit(wrong > 0 ? 1 : 0);
}

const json = <T>(path: string | undefined, name: string): T => JSON.parse(readFileSync(path ?? fail(`indica --${name}`), 'utf8'));
const concept = json<GameConcept>(values.concept, 'concept');
const mandate = json<Mandate>(values.mandate, 'mandate');
for (let start = 0; start < Number(values.starts); start++) {
  const reserved = seedProblem(mandate.seed + start);
  if (reserved) fail(reserved);
}
const pause = new AbortController();
// Ctrl+C, chiusura del terminale, arresto del sistema. Al secondo segnale si esce subito: il registro regge lo stesso.
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK'] as const) process.on(signal, () => {
  if (pause.signal.aborted) process.exit(3);
  console.log('Mi metto in pausa…');
  pause.abort();
});

if (rulesFile) console.log(`Regole del progetto: ${rules.list.length}, da ${rulesFile}`);
const renderer = new SnapshotRenderer();
if (!values['no-images']) await renderer.open().catch((error: Error) => fail(`${error.message}\nPer lavorare senza immagini aggiungi --no-images.`));

const options: KernelOptions = {
  store, evaluate, ...(values['no-images'] ? {} : { photographer: photographer(renderer, join(out, 'snapshots')) }),
  // Il Critic simulato non sa giudicare, ma apre le immagini: se mancano o sono vuote se ne accorge.
  roles: { architect: mockArchitect, critic: async (request, signal) => { openedImages(request); return mockCritic()(request, signal); }, director: mockDirector },
  stopRequested: () => values.finish, pause: pause.signal,
  setup: { rules: RULES_VERSION, verifier: VERIFIER_VERSION, trials: Number(values.trials), project_rules: rules.fingerprint }, rules,
  onEvents: (events, state) => {
    for (const event of events) {
      if (event.type === 'snapshot_taken' && event.problem) console.log(`${event.attempt_id}  immagini non riuscite: ${event.problem}`);
      if (event.type === 'level_updated') console.log(`${event.attempt_id}  ${state.evaluation.total.toFixed(3)}  ${JSON.stringify(state.evaluation.aspects)}`);
      if (event.type === 'decision' && event.decision.rule_id?.startsWith('K')) console.log(`${event.decision.rule_id}: ${event.decision.rationale}`);
    }
  },
};

function resume(run_id: string): Kernel {
  try {
    return Kernel.resume(options, run_id, { accept_changes: values['accept-changes'] });
  } catch (error) {
    if (!(error instanceof SetupChanged)) throw error;
    return fail(`${error.message}\nI voti di prima e quelli di adesso non si possono confrontare. Rimetti tutto com'era, oppure aggiungi --accept-changes: il livello corrente viene rimisurato e si continua da lì.`);
  }
}

const known = new Set(store.runs().map(({ run_id }) => run_id));
const finished = [];
for (let start = 0; start < Number(values.starts) && !pause.signal.aborted; start++) {
  const run_id = `run_${String(start + 1).padStart(4, '0')}`;
  const kernel = known.has(run_id)
    ? resume(run_id)
    : Kernel.start(options, { run_id, concept, mandate: { ...mandate, seed: mandate.seed + start }, level: compile(MockDesigner.naive(1), concept, 'level_draft', LEVEL_AREA) });
  if (known.has(run_id) && (!isDeepStrictEqual(kernel.state.concept, concept) || kernel.state.mandate.mission !== mandate.mission || !isDeepStrictEqual(kernel.state.mandate.budget, mandate.budget)))
    console.log(`${run_id}: concept o mandato sono cambiati su disco. Questo lavoro continua con quelli di quando è cominciato; per usare i nuovi indica un'altra cartella.`);
  const state = await kernel.run();
  if (!state.ended) break;
  const level = store.level(state.level_hash);
  const final = remeasure(level, state);
  console.log(`${run_id}: ${state.ended}, voto rimisurato ${final.total}`);
  finished.push({ run_id, state, level, final });
}
if (pause.signal.aborted) {
  store.close();
  await renderer.close();
  lease!.release();
  console.log('In pausa. Lo stesso comando riprende da qui.');
  process.exit(3);
}
// Con più partenze si tiene la migliore, confrontata sui voti rimisurati.
const best = finished.reduce((champion, candidate) => (candidate.final.total > champion.final.total ? candidate : champion));
writeFileSync(join(out, 'level.json'), `${JSON.stringify(best.level, null, 1)}\n`);
writeFileSync(join(out, 'tape.json'), `${JSON.stringify(best.final.playtest?.tape ?? [])}\n`);
writeFileSync(join(out, 'report.md'), report(store, best.run_id, best.state, best.final, rules));
console.log(`Resoconto: ${join(out, 'report.md')}`);
store.close();
lease!.release();
if (renderer.starts > 1) console.log(`Il browser delle immagini è stato riavviato ${renderer.starts - 1} volte`);
await renderer.close();
