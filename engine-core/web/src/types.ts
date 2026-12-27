export type Vec3 = [number, number, number];
/** Quaternione `[x, y, z, w]`. */
export type Quaternion = [number, number, number, number];
export type Axis = 'x' | 'y' | 'z';
export type StateHash = string;

export type Support = { type: 'surface' | 'attached'; target_id: string } | { type: 'none' };
export type SupportType = Support['type'];
export type Primitive = 'cube' | 'sphere' | 'cylinder' | 'capsule' | 'plane';

export interface Material { id: string; base_color: Vec3; roughness: number; metallic: number }

export interface Transform { position: Vec3; rotation: Quaternion; scale: Vec3 }

export interface Entity {
  id: string;
  semantic_class: string;
  mesh: { primitive: Primitive };
  transform: Transform;
  material_id: string;
  body: 'static' | 'dynamic';
  support: Support;
}

export type Light =
  | { id: string; type: 'directional'; direction: Vec3; color: Vec3; intensity: number }
  | { id: string; type: 'point'; position: Vec3; color: Vec3; intensity: number };

export interface Camera { id: string; position: Vec3; target: Vec3; fov_y_deg: number; near: number; far: number }

export interface Scene {
  schema_version: '0.1';
  scene_id: string;
  seed: number;
  bounds: { min: Vec3; max: Vec3 };
  environment: { ambient_color: Vec3; ambient_intensity: number };
  materials: Material[];
  entities: Entity[];
  lights: Light[];
  cameras: Camera[];
}

export interface PlaceOnSurfaceArgs { entity_id: string; surface_id: string; x?: number; z?: number }

/** Sposta `entity_id` finché non compenetra più `other_id`. */
export interface ResolvePenetrationArgs { entity_id: string; other_id: string }

export type SimpleOperation =
  | { op: 'add_entity'; entity: Entity }
  | { op: 'remove_entity'; entity_id: string }
  | { op: 'translate'; entity_id: string; axis: Axis; value: number }
  | { op: 'set_position'; entity_id: string; value: Vec3 }
  | { op: 'rotate'; entity_id: string; axis: Axis; value: number }
  | { op: 'set_scale'; entity_id: string; value: Vec3 }
  | { op: 'set_support'; entity_id: string; support: Support }
  | { op: 'set_material'; entity_id: string; material_id: string }
  | { op: 'add_material'; material: Material }
  | { op: 'add_light' | 'set_light'; light: Light }
  | { op: 'add_camera' | 'set_camera'; camera: Camera };

export type SkillCall =
  | { op: 'call_skill'; skill_id: 'place_on_surface'; args: PlaceOnSurfaceArgs }
  | { op: 'call_skill'; skill_id: 'resolve_penetration'; args: ResolvePenetrationArgs };

export type Operation = SimpleOperation | SkillCall;

export interface SceneDelta {
  schema_version: '0.1';
  delta_id: string;
  scene_id: string;
  base_state_hash: StateHash;
  extends_attempt_id: string | null;
  author: { role: string; model_profile_id: string; prompt_version_id: string };
  intent: string;
  operations: Operation[];
}

export type CheckName = 'schema' | 'bounds' | 'class' | 'support' | 'penetration' | 'scale' | 'visibility';
export type CheckStatus = 'pass' | 'fail' | 'not_applicable';
export type CheckOrigin = 'new' | 'worsened' | 'targeted' | 'inherited';

export interface CheckResult {
  check: CheckName;
  quantity: string;
  status: CheckStatus;
  origin: CheckOrigin;
  entity_ids: string[];
  measured: number | null;
  tolerance?: number;
  allowed?: [number, number];
  unit: 'm' | 'count' | 'ratio' | null;
  detail?: string;
  suggested_operation?: Operation;
}

export interface VerificationReport {
  schema_version: '0.1';
  report_id: string;
  state_hash: StateHash | null;
  base_state_hash: StateHash | null;
  verifier_version: string;
  result: 'pass' | 'pass_with_unknowns' | 'fail';
  checks: CheckResult[];
}

export interface ClassRule {
  height_m: [number, number] | null;
  footprint_m: [number, number] | null;
  allowed_support: SupportType[];
}

export type ClassCatalog = Record<string, ClassRule>;

export interface SnapshotView {
  camera_id: string;
  /** La camera usata, anche se l'ha generata l'engine: così l'immagine si può rifare. */
  camera: Camera;
  files: { rgb: string; depth: string; entity_id: string };
  entity_colors: Record<string, number>;
}

export interface Snapshot {
  schema_version: '0.1';
  snapshot_id: string;
  state_hash: StateHash;
  renderer: { name: string; version: string; backend: string; adapter: string };
  views: SnapshotView[];
}

export interface CritiqueFinding {
  aspect: 'lighting' | 'occlusion' | 'composition' | 'intent_match';
  severity: 'low' | 'medium' | 'high';
  entity_ids: string[];
  view: string;
  observation: string;
  suggestion: string;
}

export interface CritiqueReport {
  schema_version: '0.1';
  critique_id: string;
  snapshot_id: string;
  author: SceneDelta['author'];
  verdict: 'approve' | 'reject';
  findings: CritiqueFinding[];
}

export interface Decision {
  schema_version: '0.1';
  decision_id: string;
  run_id: string;
  task_id: string | null;
  class: 'operational' | 'strategic' | 'evolutionary';
  subject: string;
  outcome: string;
  decided_by: 'kernel' | 'director' | 'architect' | 'critic' | 'dreamer' | 'challenger';
  rule_id: string | null;
  evidence: string[];
  alternatives: string[];
  rationale: string;
}

export interface Mandate {
  schema_version: '0.1';
  mandate_id: string;
  mission: string;
  targets?: { accepted_scenes?: number; level_score?: number };
  limits: { max_entities_per_scene: number; primitives_only: true };
  budget: { wall_clock_minutes: number; max_tasks: number; max_attempts_per_task: number; disk_mb: number };
  dream_budget: { wall_clock_minutes: number; max_holdout_runs: number };
  seed: number;
}
