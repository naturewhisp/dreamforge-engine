import type { Operation, Scene, SceneDelta, SimpleOperation, Vec3 } from '../types.ts';

export interface Mover {
  entity_id: string;
  /** Spostamento dal punto di partenza al punto più lontano. */
  offset: Vec3;
  /** Durata di andata e ritorno. */
  period_s: number;
  phase: number;
}

export interface LevelRules {
  /** Punto in cui il giocatore appoggia i piedi all'inizio. */
  player_spawn: Vec3;
  goal_id: string;
  hazard_ids: string[];
  collectible_ids: string[];
  movers: Mover[];
}

export interface Level {
  schema_version: '0.1';
  level_id: string;
  concept_id: string;
  scene: Scene;
  rules: LevelRules;
}

export type RuleOperation =
  | { op: 'set_spawn'; value: Vec3 }
  | { op: 'set_goal'; entity_id: string }
  | { op: 'set_hazard' | 'set_collectible'; entity_id: string; value: boolean }
  | { op: 'set_mover'; mover: Mover }
  | { op: 'remove_mover'; entity_id: string };

/** Modifica di un livello: prima la scena, poi le regole di gioco. */
export interface LevelDelta extends Omit<SceneDelta, 'scene_id' | 'operations'> {
  level_id: string;
  scene_operations: Operation[];
  rule_operations: RuleOperation[];
}

/** Operazioni senza skill: rigiocarle dà lo stesso risultato anche se una skill cambia. */
export interface ExpandedOperations { scene_operations: SimpleOperation[]; rule_operations: RuleOperation[] }

export interface GameConcept {
  schema_version: '0.1';
  concept_id: string;
  title: string;
  pitch: string;
  pillars: string[];
  mood: string;
  /** Quota di tentativi falliti attesa all'inizio e alla fine del livello, da 0 a 1. */
  difficulty: { start: number; end: number };
  target_time_s: number;
  optional_collectibles: number;
}
