import { canonicalJson, sha256, stateHash } from '../canonical.ts';
import { applyOperations, type DeltaErrorCode } from '../delta.ts';
import { quantize } from '../numbers.ts';
import { validateContract, type ContractError } from '../schema.ts';
import type { StateHash, Vec3 } from '../types.ts';
import { checkLevel } from './level.ts';
import type { ExpandedOperations, Level, LevelDelta, LevelRules, RuleOperation } from './types.ts';

export interface LevelDeltaError {
  code: Exclude<DeltaErrorCode, 'wrong_scene'> | 'wrong_level';
  message: string;
  operation_index?: number;
  details?: ContractError[];
}

export type ApplyLevelResult =
  | { ok: true; level: Level; state_hash: StateHash; expanded: ExpandedOperations }
  | { ok: false; error: LevelDeltaError };

/** Hash di scena e regole. Come per la scena, nomi del livello e ordine degli elenchi non contano. */
export function levelHash({ scene, rules }: Level): StateHash {
  return sha256(canonicalJson({
    scene: stateHash(scene),
    rules: {
      ...rules,
      hazard_ids: [...rules.hazard_ids].sort(),
      collectible_ids: [...rules.collectible_ids].sort(),
      movers: [...rules.movers].sort((a, b) => (a.entity_id < b.entity_id ? -1 : 1)),
    },
  }));
}

/** Applica un delta a una copia del livello approvato. O tutto o niente. */
export function applyLevelDelta(base: Level, value: unknown, { previous }: { previous?: ExpandedOperations } = {}): ApplyLevelResult {
  const shape = validateContract('level_delta', value);
  if (shape.length > 0) return failed('invalid_schema', 'il delta non rispetta lo schema', shape);
  const delta = value as LevelDelta;
  if (delta.level_id !== base.level_id) return failed('wrong_level', `il delta riguarda ${delta.level_id}, non ${base.level_id}`);
  if (delta.base_state_hash !== levelHash(base)) return failed('stale_base', 'la base del delta non è il livello approvato corrente');
  if ((delta.extends_attempt_id !== null) !== (previous !== undefined)) return failed('previous_attempt_mismatch', 'extends_attempt_id e operazioni precedenti vanno forniti insieme');

  return applyLevelOperations(base, delta, previous);
}

/** Come `applyLevelDelta`, ma per operazioni già accettate: non controlla forma e base. */
export function applyLevelOperations(base: Level, operations: Pick<LevelDelta, 'scene_operations' | 'rule_operations'>, previous?: ExpandedOperations): ApplyLevelResult {
  const level = structuredClone(base);
  const scene = applyOperations(level.scene, previous?.scene_operations ?? [], operations.scene_operations);
  if (!scene.ok) return { ok: false, error: scene.error as LevelDeltaError };
  const rules = [...(previous?.rule_operations ?? []), ...operations.rule_operations];
  for (const operation of rules) {
    const problem = applyRule(level.rules, operation);
    if (problem) return failed('unknown_id', problem);
  }
  const problems = checkLevel(level);
  if (problems.length > 0) return failed('invalid_result', 'il delta produce un livello non valido', problems);
  return { ok: true, level, state_hash: levelHash(level), expanded: { scene_operations: scene.expanded, rule_operations: structuredClone(rules) } };
}

const failed = (code: LevelDeltaError['code'], message: string, details?: ContractError[]): ApplyLevelResult => ({ ok: false, error: { code, message, ...(details ? { details } : {}) } });

/** I riferimenti a oggetti inesistenti li trova `checkLevel` alla fine. */
function applyRule(rules: LevelRules, operation: RuleOperation): string | null {
  const toggle = (ids: string[], id: string, value: boolean) => (value ? [...new Set([...ids, id])] : ids.filter((other) => other !== id));
  switch (operation.op) {
    case 'set_spawn': rules.player_spawn = operation.value.map(quantize) as Vec3; return null;
    case 'set_goal': rules.goal_id = operation.entity_id; return null;
    case 'set_hazard': rules.hazard_ids = toggle(rules.hazard_ids, operation.entity_id, operation.value); return null;
    case 'set_collectible': rules.collectible_ids = toggle(rules.collectible_ids, operation.entity_id, operation.value); return null;
    case 'set_mover': {
      const { mover } = operation;
      rules.movers = [...rules.movers.filter(({ entity_id }) => entity_id !== mover.entity_id), { ...mover, offset: mover.offset.map(quantize) as Vec3 }];
      return null;
    }
    case 'remove_mover': {
      if (!rules.movers.some(({ entity_id }) => entity_id === operation.entity_id)) return `${operation.entity_id} non è una piattaforma mobile`;
      rules.movers = rules.movers.filter(({ entity_id }) => entity_id !== operation.entity_id);
      return null;
    }
  }
}
