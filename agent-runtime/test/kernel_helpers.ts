import { readFileSync } from 'node:fs';
import { verify, type GameConcept, type Level, type Mandate } from '@dreamforge/engine-web';
import { compile, LEVEL_AREA } from '../src/blueprint.ts';
import type { Evaluate } from '../src/kernel/evaluate.ts';
import type { KernelOptions, NewRun } from '../src/kernel/kernel.ts';
import { Store } from '../src/kernel/store.ts';
import { MockDesigner } from '../src/mock_designer.ts';
import { mockArchitect, mockCritic, mockDirector } from '../src/roles/mock.ts';

const read = (path: string) => JSON.parse(readFileSync(new URL(`../../contracts/examples/${path}`, import.meta.url), 'utf8'));
export const concept: GameConcept = read('game_concept/valid/rooftops.json');
export const startLevel = (): Level => compile(MockDesigner.naive(1), concept, 'level_draft', LEVEL_AREA);

export const mandate = (over: Partial<Mandate['budget']> = {}, targets?: Mandate['targets']): Mandate => {
  const { targets: _, ...rest } = read('mandate/valid/one_level.json') as Mandate;
  return { ...rest, budget: { wall_clock_minutes: 600, max_tasks: 1000, max_attempts_per_task: 4, disk_mb: 1000, ...over }, ...(targets ? { targets } : {}), seed: 11 };
};

/** Misura finta e veloce: verificatore vero, voti contati sulla forma del livello, nessuna simulazione. */
export const quickEvaluate: Evaluate = ({ level, base, max_entities, defect }) => {
  const report = verify(level.scene, { reportId: 'ver_quick', base: base.scene, maxEntities: max_entities, ...(defect ? { targets: [{ check: defect.check, entity_id: defect.entity_id }] } : {}) });
  const failing = report.checks.filter(({ status }) => status === 'fail');
  const count = (kind: string) => level.scene.entities.filter(({ id }) => id.startsWith(kind)).length;
  const widths = new Set(level.scene.entities.map(({ transform }) => transform.scale[0])).size;
  const round = (value: number) => Math.round(Math.min(1, value) * 1000) / 1000;
  const aspects = { difficulty: round(count('hazard') / 3), variety: round(widths / 14), pacing: round(count('platform') / 16), exploration: round(count('ledge') / 4), readability: 1 };
  return {
    blocked_by: failing.filter(({ origin }) => origin !== 'inherited').map(({ check, entity_ids }) => `${check}: ${entity_ids.join(', ')}`),
    aspects, total: round(Object.values(aspects).reduce((sum, value) => sum + value, 0) / 5), verification: report.result,
    inherited: failing.filter(({ origin }) => origin === 'inherited').map(({ check, quantity, entity_ids }) => ({ check, quantity, entity_id: entity_ids[0]!, detail: `${check}.${quantity} fuori misura` })),
    playtest: { edges: [], duration_s: count('platform') * 2 },
  };
};

type Options = Partial<Omit<KernelOptions, 'store' | 'roles'>> & { roles?: Partial<KernelOptions['roles']> };
export const options = (store: Store, { roles, ...over }: Options = {}): KernelOptions => ({
  store, evaluate: quickEvaluate, limits: { timeout_ms: 1000, retries: 0 }, clock: () => 0, ...over,
  roles: { architect: mockArchitect, critic: mockCritic(), director: mockDirector, ...roles },
});
export const newRun = (over: Partial<NewRun> = {}): NewRun => ({ run_id: 'run_0001', mandate: mandate({ max_tasks: 12 }), concept, level: startLevel(), ...over });
export const memoryStore = (): Store => new Store(':memory:');
