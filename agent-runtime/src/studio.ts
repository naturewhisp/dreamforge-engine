/**
 * Avvia lo studio su un mandato, o riprende un'esecuzione interrotta. I ruoli sono ancora simulati.
 *
 * Uso: `npm run studio -- --concept <file> --mandate <file> --out <cartella> [--starts 1] [--trials 16] [--no-images]`
 *      `npm run studio -- --replay --out <cartella> [--measure]`
 * Le immagini per il Critic richiedono Chrome o Edge; con `--no-images` se ne fa a meno.
 * Ctrl+C ferma in modo ordinato. Lanciare di nuovo lo stesso comando riprende da dove si era.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import type { GameConcept, Mandate } from '@dreamforge/engine-web';
import { SnapshotRenderer } from '@dreamforge/engine-web/render';
import { compile, LEVEL_AREA } from './blueprint.ts';
import { engineEvaluate } from './kernel/evaluate.ts';
import { Kernel, type KernelOptions } from './kernel/kernel.ts';
import { replay } from './kernel/replay.ts';
import { Store } from './kernel/store.ts';
import { MockDesigner } from './mock_designer.ts';
import { photographer } from './photographer.ts';
import { remeasure, report } from './report.ts';
import { seedProblem } from './reserved.ts';
import { mockArchitect, mockCritic, mockDirector, openedImages } from './roles/mock.ts';

const { values } = parseArgs({
  options: {
    concept: { type: 'string' }, mandate: { type: 'string' }, out: { type: 'string' }, starts: { type: 'string', default: '1' }, trials: { type: 'string', default: '16' },
    'no-images': { type: 'boolean', default: false }, replay: { type: 'boolean', default: false }, measure: { type: 'boolean', default: false },
  },
});
const fail = (message: string): never => {
  console.error(message);
  process.exit(2);
};
const out = values.out ?? fail('indica --out');
mkdirSync(out, { recursive: true });
const store = new Store(join(out, 'studio.sqlite'));
const evaluate = engineEvaluate({ trials: Number(values.trials) });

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
let stopping = false;
process.on('SIGINT', () => { stopping = true; });

const renderer = new SnapshotRenderer();
if (!values['no-images']) await renderer.open().catch((error: Error) => fail(`${error.message}\nPer lavorare senza immagini aggiungi --no-images.`));

const options: KernelOptions = {
  store, evaluate, ...(values['no-images'] ? {} : { photographer: photographer(renderer, join(out, 'snapshots')) }),
  // Il Critic simulato non sa giudicare, ma apre le immagini: se mancano o sono vuote se ne accorge.
  roles: { architect: mockArchitect, critic: async (request, signal) => { openedImages(request); return mockCritic()(request, signal); }, director: mockDirector },
  stopRequested: () => stopping,
  onEvents: (events, state) => {
    for (const event of events) {
      if (event.type === 'snapshot_taken' && event.problem) console.log(`${event.attempt_id}  immagini non riuscite: ${event.problem}`);
      if (event.type === 'level_updated') console.log(`${event.attempt_id}  ${state.evaluation.total.toFixed(3)}  ${JSON.stringify(state.evaluation.aspects)}`);
      if (event.type === 'decision' && event.decision.rule_id?.startsWith('K')) console.log(`${event.decision.rule_id}: ${event.decision.rationale}`);
    }
  },
};

const known = new Set(store.runs().map(({ run_id }) => run_id));
const finished = [];
for (let start = 0; start < Number(values.starts) && !stopping; start++) {
  const run_id = `run_${String(start + 1).padStart(4, '0')}`;
  const kernel = known.has(run_id)
    ? Kernel.resume(options, run_id)
    : Kernel.start(options, { run_id, concept, mandate: { ...mandate, seed: mandate.seed + start }, level: compile(MockDesigner.naive(1), concept, 'level_draft', LEVEL_AREA) });
  const state = await kernel.run();
  const level = store.level(state.level_hash);
  const final = remeasure(level, state);
  console.log(`${run_id}: ${state.ended}, voto rimisurato ${final.total}`);
  finished.push({ run_id, state, level, final });
}
// Con più partenze si tiene la migliore, confrontata sui voti rimisurati.
const best = finished.reduce((champion, candidate) => (candidate.final.total > champion.final.total ? candidate : champion));
writeFileSync(join(out, 'level.json'), `${JSON.stringify(best.level, null, 1)}\n`);
writeFileSync(join(out, 'tape.json'), `${JSON.stringify(best.final.playtest?.tape ?? [])}\n`);
writeFileSync(join(out, 'report.md'), report(store, best.run_id, best.state, best.final));
console.log(`Resoconto: ${join(out, 'report.md')}`);
store.close();
if (renderer.starts > 1) console.log(`Il browser delle immagini è stato riavviato ${renderer.starts - 1} volte`);
await renderer.close();
