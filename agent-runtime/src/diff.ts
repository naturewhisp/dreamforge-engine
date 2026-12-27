import { canonicalEqual, type Entity, type Level, type Operation, type RuleOperation } from '@dreamforge/engine-web';

/** Le operazioni che portano da un livello a un altro costruito nello stesso spazio. */
export function diffLevels(from: Level, to: Level): { scene_operations: Operation[]; rule_operations: RuleOperation[] } {
  const [before, after] = [byId(from.scene.entities), byId(to.scene.entities)];
  const scene_operations: Operation[] = [];
  for (const [id, entity] of after) if (!before.has(id)) scene_operations.push({ op: 'add_entity', entity });
  for (const [entity_id, { transform, support, material_id }] of after) {
    const old = before.get(entity_id);
    if (!old) continue;
    if (!canonicalEqual(old.transform.scale, transform.scale)) scene_operations.push({ op: 'set_scale', entity_id, value: transform.scale });
    if (!canonicalEqual(old.transform.position, transform.position)) scene_operations.push({ op: 'set_position', entity_id, value: transform.position });
    if (!canonicalEqual(old.support, support)) scene_operations.push({ op: 'set_support', entity_id, support });
    if (old.material_id !== material_id) scene_operations.push({ op: 'set_material', entity_id, material_id });
  }
  // Prima ciò che poggia su qualcosa, poi ciò che regge.
  const removed = [...before.values()].filter(({ id }) => !after.has(id)).sort((a, b) => Number(b.support.type !== 'none') - Number(a.support.type !== 'none'));
  scene_operations.push(...removed.map(({ id }): Operation => ({ op: 'remove_entity', entity_id: id })));

  const rule_operations: RuleOperation[] = [];
  const toggles = (op: 'set_hazard' | 'set_collectible', old: string[], now: string[]) => {
    rule_operations.push(...old.filter((id) => !now.includes(id)).map((entity_id) => ({ op, entity_id, value: false })), ...now.filter((id) => !old.includes(id)).map((entity_id) => ({ op, entity_id, value: true })));
  };
  if (!canonicalEqual(from.rules.player_spawn, to.rules.player_spawn)) rule_operations.push({ op: 'set_spawn', value: to.rules.player_spawn });
  if (from.rules.goal_id !== to.rules.goal_id) rule_operations.push({ op: 'set_goal', entity_id: to.rules.goal_id });
  toggles('set_hazard', from.rules.hazard_ids, to.rules.hazard_ids);
  toggles('set_collectible', from.rules.collectible_ids, to.rules.collectible_ids);
  const movers = new Map(from.rules.movers.map((mover) => [mover.entity_id, mover]));
  for (const mover of to.rules.movers) {
    if (!canonicalEqual(movers.get(mover.entity_id), mover)) rule_operations.push({ op: 'set_mover', mover });
    movers.delete(mover.entity_id);
  }
  for (const entity_id of movers.keys()) rule_operations.push({ op: 'remove_mover', entity_id });
  return { scene_operations, rule_operations };
}

const byId = (entities: Entity[]): Map<string, Entity> => new Map(entities.map((entity) => [entity.id, entity]));
