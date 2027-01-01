import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import type { ArchitectRequest } from '../../agent-runtime/src/roles/types.ts';
import { outside, readSuite, suiteFile } from './cli.ts';
import { CONCEPTS } from './concepts.ts';
import { deltaTo, MIX, solution, type Kind, type Task } from './make.ts';
import { idle, solve } from './run.ts';

const suites = { train: readSuite(suiteFile('train')), validation: readSuite(suiteFile('validation')) };
const all = Object.values(suites).flat();
/** Tre specie a campione, da due gruppi: tutti e venti li ricontrolla `npm run tasks -- check`, che dura minuti. */
const samples = (['non si finisce', 'senza premi', 'vicolo cieco'] as Kind[]).map((kind, index) => suites[index === 1 ? 'validation' : 'train'].find((task) => task.kind === kind)!);

test('due gruppi pubblici da dieci, con ogni specie di guasto e nessun concept in comune', () => {
  for (const tasks of Object.values(suites)) assert.deepEqual(tasks.map(({ kind }) => kind), MIX.flat());
  assert.equal(new Set(all.map(({ task_id }) => task_id)).size, all.length);
  const concepts = Object.values(CONCEPTS).flat().map(({ concept_id }) => concept_id);
  assert.equal(new Set(concepts).size, 6);
});

for (const task of samples) test(`compito «${task.kind}»: chi sta fermo non passa, la soluzione nota sì e al primo colpo`, async () => {
  const still = await solve(task, idle, { attempts: 1 });
  assert.deepEqual([still.accepted, still.recovered], [false, 0]);
  const known = await solve(task, ({ level }) => deltaTo(level, solution(task), 'delta_nota'));
  assert.deepEqual([known.accepted, known.applicable_first, known.attempts, known.recovered], [true, true, 1, 1]);
});

test('chi sbaglia riprova sapendo perché, e chi non risponde consuma un tentativo', async () => {
  const task = samples[0]!;
  const seen: ArchitectRequest[] = [];
  const outcome = await solve(task, (request) => {
    seen.push(request);
    if (seen.length === 1) throw new Error('memoria finita');
    if (seen.length === 2) return { ...deltaTo(request.level, request.level, 'delta_x'), base_state_hash: 'sha256:altro' } as never;
    return deltaTo(request.level, solution(task), 'delta_nota');
  });
  assert.deepEqual([outcome.accepted, outcome.applicable_first, outcome.attempts], [true, false, 3]);
  assert.ok(seen[1]!.findings.some((line) => line.includes('memoria finita')));
  assert.ok(seen[2]!.findings.length > seen[1]!.findings.length);
  // Il livello buono è la soluzione: chi lavora non deve poterlo leggere.
  assert.ok(!JSON.stringify(seen).includes('"good"'));
});

test('l’esame finale non può stare nel repository', () => {
  const root = fileURLToPath(new URL('../..', import.meta.url));
  for (const folder of [root, `${root}/runs/esame`, 'benchmarks/tasks']) assert.throws(() => outside(folder), /fuori dal repository/);
  assert.ok(outside(`${root}/../esame-dreamforge`));
});
