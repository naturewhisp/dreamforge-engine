import type { Scene, Vec3 } from '../types.ts';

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
