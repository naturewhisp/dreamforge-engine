import { stateHash } from './canonical.ts';
import { canonicalQuaternion, quantize } from './numbers.ts';
import { rotateWorld } from './rotation.ts';
import { checkScene } from './scene.ts';
import { validateContract, type ContractError } from './schema.ts';
import { placeOnSurface, SkillError } from './skills.ts';
import type { Entity, Operation, Scene, SceneDelta, SimpleOperation, StateHash, Vec3 } from './types.ts';

export type DeltaErrorCode =
  | 'invalid_schema'
  | 'wrong_scene'
  | 'stale_base'
  | 'previous_attempt_mismatch'
  | 'unknown_entity'
  | 'unknown_id'
  | 'duplicate_id'
  | 'in_use'
  | 'skill_failed'
  | 'invalid_result';

export interface DeltaError {
  code: DeltaErrorCode;
  message: string;
  /** Posizione dell'operazione fallita dentro il delta. */
  operation_index?: number;
  details?: ContractError[];
}

export type ApplyResult =
  | { ok: true; scene: Scene; state_hash: StateHash; expanded_operations: SimpleOperation[] }
  | { ok: false; error: DeltaError };

export interface ApplyOptions {
  /** Operazioni già espanse del tentativo indicato da `extends_attempt_id`. */
  previousOperations?: SimpleOperation[];
}

class OperationError extends Error {
  readonly code: DeltaErrorCode;
  constructor(code: DeltaErrorCode, message: string) {
    super(message);
    this.code = code;
  }
}

/** Applica un delta a una copia dello stato approvato. La base non viene mai modificata. */
export function applyDelta(base: Scene, value: unknown, options: ApplyOptions = {}): ApplyResult {
  const details = validateContract('scene_delta', value);
  if (details.length > 0) return failed('invalid_schema', 'il delta non rispetta lo schema', { details });
  const delta = value as SceneDelta;
  if (delta.scene_id !== base.scene_id) return failed('wrong_scene', `il delta riguarda ${delta.scene_id}, non ${base.scene_id}`);
  if (delta.base_state_hash !== stateHash(base)) return failed('stale_base', 'la base del delta non è lo stato approvato corrente');
  if ((delta.extends_attempt_id !== null) !== (options.previousOperations !== undefined)) {
    return failed('previous_attempt_mismatch', 'extends_attempt_id e operazioni precedenti vanno forniti insieme');
  }

  const scene = structuredClone(base);
  const outcome = applyOperations(scene, options.previousOperations ?? [], delta.operations);
  if (!outcome.ok) return { ok: false, error: outcome.error };
  const { expanded } = outcome;
  const problems = checkScene(scene);
  if (problems.length > 0) return failed('invalid_result', 'il delta produce una scena non valida', { details: problems });
  return { ok: true, scene, state_hash: stateHash(scene), expanded_operations: expanded };
}

/** Esegue le operazioni **sulla scena ricevuta**, espandendo le skill. Chi chiama passa una copia. */
export function applyOperations(scene: Scene, previous: Operation[], operations: Operation[]): { ok: true; expanded: SimpleOperation[] } | { ok: false; error: DeltaError } {
  const expanded: SimpleOperation[] = [];
  const run = (operation: Operation) => {
    for (const simple of expand(scene, operation)) {
      applySimple(scene, simple);
      expanded.push(simple);
    }
  };
  let index: number | undefined;
  try {
    previous.forEach(run);
    for (index = 0; index < operations.length; index++) run(operations[index]!);
  } catch (error) {
    if (error instanceof OperationError) return { ok: false, error: { code: error.code, message: error.message, ...(index === undefined ? {} : { operation_index: index }) } };
    throw error;
  }
  return { ok: true, expanded };
}

function failed(code: DeltaErrorCode, message: string, extra: Partial<DeltaError> = {}): ApplyResult {
  return { ok: false, error: { code, message, ...extra } };
}

function expand(scene: Scene, operation: Operation): SimpleOperation[] {
  if (operation.op !== 'call_skill') return [operation];
  try {
    return placeOnSurface(scene, operation.args);
  } catch (error) {
    if (error instanceof SkillError) throw new OperationError('skill_failed', error.message);
    throw error;
  }
}

function applySimple(scene: Scene, operation: SimpleOperation): void {
  switch (operation.op) {
    case 'add_entity': {
      const entity = structuredClone(operation.entity);
      insert(scene.entities, entity);
      entity.transform.position = entity.transform.position.map(quantize) as Vec3;
      entity.transform.scale = entity.transform.scale.map(quantize) as Vec3;
      entity.transform.rotation = canonicalQuaternion(entity.transform.rotation);
      return;
    }
    case 'remove_entity': {
      const entity = find(scene, operation.entity_id);
      const user = scene.entities.find(({ support }) => support.type !== 'none' && support.target_id === entity.id);
      if (user) throw new OperationError('in_use', `${entity.id} regge ${user.id}`);
      scene.entities.splice(scene.entities.indexOf(entity), 1);
      return;
    }
    case 'translate': {
      const { position } = find(scene, operation.entity_id).transform;
      const axis = 'xyz'.indexOf(operation.axis);
      position[axis] = quantize(position[axis]! + operation.value);
      return;
    }
    case 'set_position':
      find(scene, operation.entity_id).transform.position = operation.value.map(quantize) as Vec3;
      return;
    case 'rotate': {
      const { transform } = find(scene, operation.entity_id);
      transform.rotation = rotateWorld(transform.rotation, operation.axis, operation.value);
      return;
    }
    case 'set_scale':
      find(scene, operation.entity_id).transform.scale = operation.value.map(quantize) as Vec3;
      return;
    case 'set_support':
      find(scene, operation.entity_id).support = structuredClone(operation.support);
      return;
    case 'set_material':
      find(scene, operation.entity_id).material_id = operation.material_id;
      return;
    case 'add_material':
      return insert(scene.materials, structuredClone(operation.material));
    case 'add_light':
      return insert(scene.lights, structuredClone(operation.light));
    case 'set_light':
      return replace(scene.lights, structuredClone(operation.light));
    case 'add_camera':
      return insert(scene.cameras, structuredClone(operation.camera));
    case 'set_camera':
      return replace(scene.cameras, structuredClone(operation.camera));
  }
}

function find(scene: Scene, id: string): Entity {
  const entity = scene.entities.find((candidate) => candidate.id === id);
  if (!entity) throw new OperationError('unknown_entity', `entità inesistente: ${id}`);
  return entity;
}

function insert<T extends { id: string }>(items: T[], item: T): void {
  if (items.some(({ id }) => id === item.id)) throw new OperationError('duplicate_id', `ID già in uso: ${item.id}`);
  items.push(item);
}

function replace<T extends { id: string }>(items: T[], item: T): void {
  const index = items.findIndex(({ id }) => id === item.id);
  if (index < 0) throw new OperationError('unknown_id', `ID inesistente: ${item.id}`);
  items[index] = item;
}
