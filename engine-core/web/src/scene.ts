import { validateContract, type ContractError } from './schema.ts';
import type { Entity, Scene } from './types.ts';

/** Nomi delle camere che l'engine genera da solo. */
const RESERVED_CAMERA_PREFIX = 'std_';
const QUATERNION_TOLERANCE = 1e-5;

/** Controlla una scena: prima la forma, poi i riferimenti e i vincoli che lo schema non può esprimere. */
export function checkScene(value: unknown): ContractError[] {
  const shape = validateContract('scene', value);
  if (shape.length > 0) return shape;
  const scene = value as Scene;
  return [...checkBounds(scene), ...checkIds(scene), ...checkEntities(scene), ...checkCameras(scene)];
}

function checkBounds({ bounds }: Scene): ContractError[] {
  const valid = bounds.min.every((low, index) => low < bounds.max[index]!);
  return valid ? [] : [{ path: '/bounds', message: 'min deve essere minore di max su ogni asse' }];
}

function checkIds(scene: Scene): ContractError[] {
  const errors: ContractError[] = [];
  for (const list of ['materials', 'entities', 'lights', 'cameras'] as const) {
    const seen = new Set<string>();
    scene[list].forEach(({ id }, index) => {
      if (seen.has(id)) errors.push({ path: `/${list}/${index}/id`, message: `ID duplicato: ${id}` });
      seen.add(id);
    });
  }
  return errors;
}

function checkEntities(scene: Scene): ContractError[] {
  const errors: ContractError[] = [];
  const materials = new Set(scene.materials.map(({ id }) => id));
  const entities = new Map(scene.entities.map((entity) => [entity.id, entity]));
  scene.entities.forEach((entity, index) => {
    const report = (field: string, message: string) => errors.push({ path: `/entities/${index}/${field}`, message });
    if (!materials.has(entity.material_id)) report('material_id', `materiale inesistente: ${entity.material_id}`);
    const length = Math.sqrt(entity.transform.rotation.reduce((sum, part) => sum + part * part, 0));
    if (Math.abs(length - 1) > QUATERNION_TOLERANCE) report('transform/rotation', 'il quaternione non è normalizzato');
    const scale = scaleProblem(entity);
    if (scale) report('transform/scale', scale);
    if (entity.support.type === 'none') return;
    const { target_id } = entity.support;
    if (target_id === entity.id) report('support/target_id', 'un oggetto non può reggere se stesso');
    else if (!entities.has(target_id)) report('support/target_id', `appoggio inesistente: ${target_id}`);
    else if (supportsItself(entity, entities)) report('support/target_id', 'ciclo di appoggi: nessun oggetto arriva a terra');
  });
  return errors;
}

/** Vincoli di scala per primitiva (contratti, §1.1). */
function scaleProblem({ mesh: { primitive }, transform: { scale: [x, y, z] } }: Entity): string | null {
  switch (primitive) {
    case 'sphere':
    case 'capsule':
      return x === y && y === z ? null : `la scala di ${primitive} deve essere uniforme`;
    case 'cylinder':
      return x === z ? null : 'la scala di cylinder deve avere x = z';
    case 'plane':
      return y === 1 ? null : 'la scala di plane deve avere y = 1';
    case 'cube':
      return null;
  }
}

function supportsItself(start: Entity, entities: Map<string, Entity>): boolean {
  const visited = new Set<string>();
  let current: Entity | undefined = start;
  while (current && current.support.type !== 'none') {
    if (visited.has(current.id)) return visited.has(start.id) && current.id === start.id;
    visited.add(current.id);
    current = entities.get(current.support.target_id);
  }
  return false;
}

function checkCameras(scene: Scene): ContractError[] {
  const errors: ContractError[] = [];
  scene.cameras.forEach((camera, index) => {
    const path = `/cameras/${index}`;
    if (camera.id.startsWith(RESERVED_CAMERA_PREFIX)) errors.push({ path: `${path}/id`, message: 'i nomi std_ sono riservati all’engine' });
    if (camera.near >= camera.far) errors.push({ path, message: 'near deve essere minore di far' });
    if (camera.position.every((value, axis) => value === camera.target[axis])) errors.push({ path, message: 'position e target coincidono' });
  });
  return errors;
}
