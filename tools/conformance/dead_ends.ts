/**
 * Prova il controllo dei vicoli ciechi su livelli casuali di cui si conosce la risposta.
 *
 * A un livello casuale si aggiunge una struttura nota: una fossa senza uscita, oppure una fossa con
 * scale o ascensore, o una terrazza da cui si torna indietro. Un vagabondo che preme comandi a caso
 * cerca poi superfici che il giocatore simulato non aveva previsto.
 * Uso: `npm run conformance:dead-ends -- <seme> <livelli>`.
 */
import { pathToFileURL } from 'node:url';
import { checkLevel, GameSimulation, playtest, TICK_RATE, type Entity, type GameConcept, type Level, type Scorecard, type Vec3 } from '@dreamforge/engine-web';
import { compile } from '../../agent-runtime/src/blueprint.ts';
import { MockDesigner } from '../../agent-runtime/src/mock_designer.ts';

const PLANTS = ['pit', 'stairs', 'lift', 'ledge'] as const;
type Plant = (typeof PLANTS)[number];

export interface Trial { levels: number; pits: number; missed: number; falseAlarms: number; unexpected: number; wandered: number; examples: string[] }

const CONCEPT: GameConcept = {
  schema_version: '0.1', concept_id: 'concept_random', title: 'Prova', pitch: 'Livelli casuali per provare i controlli.', pillars: ['Casuale'], mood: 'Neutro',
  difficulty: { start: 0.1, end: 0.4 }, target_time_s: 40, optional_collectibles: 3,
};
const BLANK: Scorecard = { blocked_by: [], aspects: { difficulty: 0, variety: 0, pacing: 0, exploration: 0, readability: 0 }, total: 0, playtest: null };
/** Più di così non si sale con un salto, che arriva a 1,69 m. */
const UNCLIMBABLE = 2.2;

export function deadEndTrial(seed: number, levels: number, { wander = true } = {}): Trial {
  const random = generator(seed);
  const trial: Trial = { levels: 0, pits: 0, missed: 0, falseAlarms: 0, unexpected: 0, wandered: 0, examples: [] };
  for (let index = 0; trial.levels < levels && index < levels * 6; index++) {
    const kind = PLANTS[trial.levels % PLANTS.length]!;
    const level = randomLevel(random, kind);
    if (!level || checkLevel(level).length > 0) continue;
    const report = playtest(level, { trials: 0 });
    if (!report.completable) continue;
    trial.levels++;
    const expected = kind === 'pit' ? ['plant_00'] : [];
    if (kind === 'pit') trial.pits++;
    const missed = expected.filter((id) => !report.dead_ends.includes(id));
    const extra = report.dead_ends.filter((id) => !expected.includes(id));
    trial.missed += missed.length;
    trial.falseAlarms += extra.length;
    const note = (text: string) => trial.examples.length < 8 && trial.examples.push(`livello ${index} (${kind}): ${text}`);
    if (missed.length > 0) note(`non visto ${missed.join(', ')}; raggiungibile: ${report.reachable.includes('plant_00')}`);
    if (extra.length > 0) note(`falso allarme ${extra.join(', ')}`);
    if (!wander) continue;
    const surprises = [...wanderer(level, random)].filter((id) => !report.reachable.includes(id));
    trial.wandered++;
    trial.unexpected += surprises.length;
    if (surprises.length > 0) note(`il vagabondo arriva a ${surprises.join(', ')}`);
  }
  return trial;
}

function randomLevel(random: () => number, kind: Plant): Level | null {
  const between = (low: number, high: number) => low + (high - low) * random();
  const designer = new MockDesigner(CONCEPT, Math.floor(random() * 2 ** 32));
  let blueprint = MockDesigner.naive(1);
  for (let change = 0; change < 14; change++) blueprint = designer.propose(blueprint, change % 4 === 0 ? 'exploration' : 'variety', BLANK);
  const level = compile(blueprint, CONCEPT, 'level_random');
  const { scene, rules } = level;
  const solid = scene.entities.filter(({ semantic_class }) => semantic_class === 'platform');
  const lowest = Math.min(...solid.map(top));
  const hosts = solid.filter(({ id }) => id.startsWith('platform') && !rules.movers.some(({ entity_id }) => entity_id === id) && !scene.entities.some(({ support }) => support.type === 'surface' && support.target_id === id));

  for (let attempt = 0; attempt < 12 && hosts.length > 0; attempt++) {
    const host = hosts[Math.floor(random() * hosts.length)]!;
    const [side, alongX] = [random() < 0.5 ? 1 : -1, random() < 0.5];
    const size = kind === 'ledge' ? 3 : 8;
    const gap = between(1, kind === 'pit' ? 3 : 2);
    const place = (away: number, across: number): [number, number] => {
      const reach = (alongX ? host.transform.scale[0] : host.transform.scale[2]) / 2 + away;
      const [hx, , hz] = host.transform.position;
      return alongX ? [hx + side * reach, hz + across] : [hx + across, hz + side * reach];
    };
    const [x, z] = place(gap + size / 2, 0);
    if (solid.some((other) => other !== host && overlaps(other, x, z, size / 2 + 1.5))) continue;
    const base = kind === 'ledge' ? top(host) + between(-1, 1) : lowest - between(UNCLIMBABLE, 5);
    const add = (id: string, [px, pz]: [number, number], height: number, scale: Vec3) => scene.entities.push(platform(id, [px, height - scale[1] / 2, pz], scale));
    add('plant_00', [x, z], base, [size, 1, size]);
    const climb = top(host) - base;
    if (kind === 'stairs') {
      // Chiocciola di quattro posizioni: ogni gradino sale 1,2 m e il successivo gli sta accanto.
      const corners = [[1, -1.6], [4.2, -1.6], [4.2, 1.6], [1, 1.6]] as const;
      for (let step = 1; step <= 40; step++) {
        const [away, across] = corners[step % 4]!;
        add(`plant_${String(step).padStart(2, '0')}`, place(gap + away, across), base + step * 1.2, [2, 0.3, 2]);
        if (climb - step * 1.2 <= 1.2 && away === 1) break;
      }
    }
    if (kind === 'lift') {
      add('plant_01', place(gap + 1.3, 0), base + 0.6, [2.4, 0.5, 2.4]);
      rules.movers.push({ entity_id: 'plant_01', offset: [0, climb - 0.6, 0], period_s: 5 + climb, phase: 0 });
    }
    scene.bounds.min = [scene.bounds.min[0] - 20, base - 8, scene.bounds.min[2] - 20];
    scene.bounds.max = [scene.bounds.max[0] + 20, scene.bounds.max[1] + 10, scene.bounds.max[2] + 20];
    return level;
  }
  return null;
}

/** Preme comandi a caso per due minuti di gioco e dice su quali superfici fisse si è fermato. */
function wanderer(level: Level, random: () => number): Set<string> {
  const sim = new GameSimulation(level);
  const start = sim.save();
  const seen = new Set<string>();
  try {
    for (let life = 0; life < 4; life++) {
      sim.restore(start);
      let [x, z, jump] = [0, 0, false];
      for (let tick = 0; tick < 30 * TICK_RATE && sim.state.status === 'playing'; tick++) {
        if (tick % 20 === 0) {
          // Quasi sempre avanti verso una superficie a caso, a volte in una direzione qualsiasi.
          const { position } = level.scene.entities[Math.floor(random() * level.scene.entities.length)]!.transform;
          const [dx, dz] = random() < 0.3 ? [position[0] - sim.feet[0], position[2] - sim.feet[2]] : [random() - 0.5, random() - 0.5];
          const length = Math.hypot(dx, dz) || 1;
          [x, z, jump] = [dx / length, dz / length, random() < 0.5];
        }
        sim.step({ x, z, jump });
        const { ground } = sim.state.checkpoint;
        if (ground) seen.add(ground);
      }
    }
  } finally {
    sim.dispose();
  }
  return seen;
}

const top = ({ transform: { position, scale } }: Entity): number => position[1] + scale[1] / 2;
const overlaps = ({ transform: { position, scale } }: Entity, x: number, z: number, margin: number): boolean =>
  Math.abs(position[0] - x) < scale[0] / 2 + margin && Math.abs(position[2] - z) < scale[2] / 2 + margin;
const round = (value: number): number => Math.round(value * 1000) / 1000 + 0;
const platform = (id: string, position: Vec3, scale: Vec3): Entity => ({
  id, semantic_class: 'platform', material_id: 'mat_ledge', mesh: { primitive: 'cube' }, body: 'static', support: { type: 'none' },
  transform: { position: position.map(round) as Vec3, rotation: [0, 0, 0, 1], scale },
});

function generator(seed: number): () => number {
  let state = seed >>> 0;
  return () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 2 ** 32;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [seed = 1, count = 200] = process.argv.slice(2).map(Number);
  const started = Date.now();
  const { examples, ...numbers } = deadEndTrial(seed, count);
  console.log(JSON.stringify(numbers), `${Math.round((Date.now() - started) / 1000)} s`);
  examples.forEach((example) => console.log(`  ${example}`));
  if (numbers.missed + numbers.falseAlarms > 0) process.exitCode = 1;
}
