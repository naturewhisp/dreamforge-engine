import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { KernelEvent } from '../src/kernel/state.ts';
import { lookBack, type Row } from '../src/retrospect.ts';

/** Un registro in miniatura: per ogni compito l'aspetto, i tentativi a vuoto e i voti della versione accettata. */
type Aspects = { difficulty: number; variety: number };
function registry(tasks: { focus: 'difficulty' | 'variety'; failed: number; to?: Aspects }[], from: Aspects = { difficulty: 0.5, variety: 0.2 }): Row[] {
  const events: object[] = [{ type: 'run_started', level_hash: 'h0', evaluation: { total: (from.difficulty + from.variety) / 2, aspects: from } }];
  tasks.forEach(({ focus, failed, to }, index) => {
    const task_id = `task_${index}`;
    events.push({ type: 'task_queued', task: { task_id, focus } });
    for (let n = 0; n < failed; n++) events.push({ type: 'attempt_proposed', attempt_id: `a${index}.${n}`, task_id }, { type: 'attempt_closed', attempt_id: `a${index}.${n}`, outcome: 'rejected', rule: 'Q4_no_gain', finding: '' });
    if (!to) return;
    const attempt_id = `a${index}.ok`;
    events.push({ type: 'attempt_proposed', attempt_id, task_id }, { type: 'attempt_closed', attempt_id, outcome: 'accepted', rule: 'R4_accept', finding: '' }, { type: 'level_updated', attempt_id, level_hash: `h${index + 1}`, evaluation: { total: (to.difficulty + to.variety) / 2, aspects: to } });
  });
  return events.map((event, index) => ({ seq: index + 1, event: event as KernelEvent }));
}
const DAY = registry([{ focus: 'variety', failed: 1, to: { difficulty: 0.38, variety: 0.6 } }, { focus: 'difficulty', failed: 9, to: { difficulty: 0.5, variety: 0.6 } }, { focus: 'difficulty', failed: 4 }]);

test('dice che cosa è costato di più, che cosa si è perso per strada e perché si è scartato', () => {
  const { upto, lessons } = lookBack(DAY, 0, () => null)!;
  assert.equal(upto, DAY.length);
  assert.deepEqual(lessons.map(({ about }) => about), ['fatica', 'scambio', 'scarti']);
  assert.match(lessons[0]!.says, /la difficoltà.*14 tentativi per 1 versione nuova.*la varietà.*2 per 1/i);
  assert.match(lessons[1]!.says, /migliorare la varietà è costato 12 punti a un altro aspetto: la difficoltà/i);
  assert.match(lessons[2]!.says, /14 tentativi su 16.*non miglioravano il voto/i);
});

test('guarda solo ciò che è successo dopo l’ultima volta; se non è successo niente, non inventa', () => {
  assert.equal(lookBack(DAY, DAY.length, () => null), null);
  const second = lookBack(DAY, 10, () => null)!;
  assert.doesNotMatch(second.lessons.map(({ says }) => says).join(' '), /varietà è costato/, 'lo scambio era già stato raccontato');
});

test('rimisura il guadagno da capo: dice se è vero o se era fortuna', () => {
  const seen: string[] = [];
  const luck = (fresh: Record<string, number>) => lookBack(DAY, 0, (hash) => { seen.push(hash); return fresh[hash]!; })!.lessons.find(({ about }) => about === 'misura')!.says;
  assert.match(luck({ h0: 0.36, h2: 0.54 }), /il guadagno è di 18 punti, durante il lavoro sembrava di 20\. È vero/);
  assert.deepEqual(seen, ['h0', 'h2'], 'si confrontano la prima e l’ultima versione');
  assert.match(luck({ h0: 0.45, h2: 0.5 }), /5 punti.*sembrava di 20.*più di metà era fortuna/i);
});
