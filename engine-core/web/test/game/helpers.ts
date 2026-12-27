import { readFileSync } from 'node:fs';
import type { Level, Mover } from '../../src/game/types.ts';
import type { Entity, Vec3 } from '../../src/types.ts';

const file = new URL('../../../../contracts/examples/level/valid/three_platforms.json', import.meta.url);
export const exampleLevel = (): Level => JSON.parse(readFileSync(file, 'utf8'));

export function block(id: string, position: Vec3, scale: Vec3, over: Partial<Entity> = {}): Entity {
  return {
    id, semantic_class: 'platform', mesh: { primitive: 'cube' }, transform: { position, rotation: [0, 0, 0, 1], scale },
    material_id: 'mat_stone', body: 'static', support: { type: 'none' }, ...over,
  };
}

interface Options { goalAt: [number, number]; hazards?: [number, number][]; coins?: Vec3[]; movers?: Mover[]; extra?: Entity[] }

/** Livello minimo: si parte sul primo blocco e il traguardo sta sul blocco che copre `goalAt`. */
export function levelWith(platforms: Entity[], { goalAt, hazards = [], coins = [], movers = [], extra = [] }: Options): Level {
  const level = exampleLevel();
  const under = ([x, z]: [number, number]) => platforms.find(({ transform: { position: p, scale: s } }) => Math.abs(p[0] - x) <= s[0] / 2 && Math.abs(p[2] - z) <= s[2] / 2)!;
  const standing = (id: string, semantic_class: string, [x, z]: [number, number], size: Vec3): Entity => {
    const base = under([x, z]);
    const top = base.transform.position[1] + base.transform.scale[1] / 2;
    return block(id, [x, top + size[1] / 2, z], size, { semantic_class, support: { type: 'surface', target_id: base.id } });
  };
  level.scene.bounds = { min: [-100, -8, -100], max: [100, 40, 100] };
  level.scene.entities = [
    ...platforms, ...extra,
    ...hazards.map((at, i) => standing(`hazard_${i}`, 'hazard', at, [0.4, 0.3, 3])),
    ...coins.map((at, i) => block(`coin_${i}`, at, [0.4, 0.4, 0.4], { semantic_class: 'collectible' })),
    standing('goal_01', 'goal', goalAt, [0.6, 2, 0.6]),
  ];
  const first = platforms[0]!.transform;
  level.rules = {
    player_spawn: [first.position[0], first.position[1] + first.scale[1] / 2, first.position[2]],
    goal_id: 'goal_01', hazard_ids: hazards.map((_, i) => `hazard_${i}`), collectible_ids: coins.map((_, i) => `coin_${i}`), movers,
  };
  return level;
}
