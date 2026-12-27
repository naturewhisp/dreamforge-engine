import { boundingBox } from '../geometry.ts';
import { checkScene } from '../scene.ts';
import { validateContract, type ContractError } from '../schema.ts';
import { inSweep } from './simulation.ts';
import type { Level } from './types.ts';

const SPAWN_TOLERANCE = 0.05;

/** Controlla un livello: forma, scena, e regole di gioco che si riferiscono a oggetti esistenti. */
export function checkLevel(value: unknown): ContractError[] {
  const shape = validateContract('level', value);
  if (shape.length > 0) return shape;
  const { scene, rules } = value as Level;
  const errors = checkScene(scene).map((error) => ({ ...error, path: `/scene${error.path}` }));
  if (errors.length > 0) return errors;

  const entities = new Map(scene.entities.map((entity) => [entity.id, entity]));
  const roles = new Map<string, string>();
  const assign = (id: string, role: string, path: string) => {
    if (!entities.has(id)) errors.push({ path, message: `oggetto inesistente: ${id}` });
    else if (roles.has(id)) errors.push({ path, message: `${id} ha già il ruolo ${roles.get(id)}` });
    else roles.set(id, role);
  };
  assign(rules.goal_id, 'traguardo', '/rules/goal_id');
  rules.hazard_ids.forEach((id, index) => assign(id, 'pericolo', `/rules/hazard_ids/${index}`));
  rules.collectible_ids.forEach((id, index) => assign(id, 'oggetto da raccogliere', `/rules/collectible_ids/${index}`));
  rules.movers.forEach(({ entity_id }, index) => {
    const path = `/rules/movers/${index}/entity_id`;
    assign(entity_id, 'piattaforma mobile', path);
    const rider = scene.entities.find(({ support }) => support.type !== 'none' && support.target_id === entity_id);
    if (rider) errors.push({ path, message: `${rider.id} poggia su una piattaforma mobile` });
  });

  const [x, y, z] = rules.player_spawn;
  const grounded = scene.entities.some((entity) => {
    if (roles.has(entity.id)) return false;
    const { min, max } = boundingBox(entity);
    return x >= min[0] && x <= max[0] && z >= min[2] && z <= max[2] && Math.abs(max[1] - y) <= SPAWN_TOLERANCE;
  });
  if (!grounded) errors.push({ path: '/rules/player_spawn', message: 'sotto la partenza non c’è una superficie fissa' });
  for (const mover of rules.movers) {
    const entity = entities.get(mover.entity_id);
    if (entity && inSweep(entity, mover, rules.player_spawn)) errors.push({ path: '/rules/player_spawn', message: `la partenza è sulla corsa di ${mover.entity_id}` });
  }
  return errors;
}
