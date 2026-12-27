import { canonicalJson, stateHash } from './canonical.ts';
import { CLASS_CATALOG } from './catalog.ts';
import { boundingBox, closestContact, mayTouch, separation, verticalGap } from './geometry.ts';
import { checkScene } from './scene.ts';
import { DISTANCE_TOLERANCE } from './tolerance.ts';
import { visibleFraction } from './visibility.ts';
import type {
  Axis, CheckName, CheckOrigin, CheckResult, ClassCatalog, Entity, Operation, Scene, VerificationReport,
} from './types.ts';

export const VERIFIER_VERSION = '0.1.0';

export { DISTANCE_TOLERANCE };
/** Quota minima di un oggetto che deve vedersi, se il compito lo chiede. Valore iniziale. */
export const MIN_VISIBLE = 0.25;
/** Peggioramenti più piccoli di così sono rumore di calcolo. */
const WORSENING_THRESHOLD = 1e-4;
const MAX_DETAIL_LENGTH = 500;

/** Difetto che un compito deve risolvere. */
export interface Target {
  check: CheckName;
  entity_id: string;
  /** Vero se il compito ammette di risolverlo togliendo l'oggetto. */
  removal_allowed?: boolean;
}

/** Oggetto che deve vedersi da una camera. Senza indicazioni vale la prima della scena. */
export interface VisibleRequest { entity_id: string; camera_id?: string; min?: number }

export interface VerifyOptions {
  reportId: string;
  /** Stato approvato di partenza. Se manca si esamina l'intera scena. */
  base?: Scene;
  targets?: Target[];
  /** Limite del mandato. */
  maxEntities?: number;
  catalog?: ClassCatalog;
  /** La visibilità si controlla solo su richiesta: di solito è normale che qualcosa sia nascosto. */
  visible?: VisibleRequest[];
}

/** Controllo ancora senza origine. `excess` dice di quanto si è fuori, per riconoscere i peggioramenti. */
interface Finding extends Omit<CheckResult, 'origin'> {
  excess: number;
}

/** Esamina una scena. Non usa modelli AI e, a parità di ingressi, dà sempre lo stesso rapporto. */
export function verify(scene: Scene, options: VerifyOptions): VerificationReport {
  const { base, targets = [] } = options;
  const problems = checkScene(scene);
  if (problems.length > 0) {
    const detail = problems.map(({ path, message }) => `${path || '/'}: ${message}`).join('; ').slice(0, MAX_DETAIL_LENGTH);
    return report(options, null, 'fail', [
      { check: 'schema', quantity: 'validity', status: 'fail', origin: 'new', entity_ids: [], measured: null, unit: null, detail },
    ]);
  }
  const before = new Map(base ? measure(base, options).map((finding) => [key(finding), finding]) : []);
  const checks = measure(scene, options).map(({ excess, ...check }): CheckResult => ({
    ...check,
    origin: origin(check, excess, before.get(key(check)), targets),
  }));
  checks.push(...removedTargets(scene, targets));

  const blocking = checks.some(({ status, origin }) => status === 'fail' && origin !== 'inherited');
  const touched = touchedEntities(scene, base);
  const unknown = checks.some(({ check, status, entity_ids }) =>
    status === 'not_applicable' && (check === 'class' || check === 'scale') && touched.has(entity_ids[0]!));
  return report(options, stateHash(scene), blocking ? 'fail' : unknown ? 'pass_with_unknowns' : 'pass', checks);
}

function report(options: VerifyOptions, state: string | null, result: VerificationReport['result'], checks: CheckResult[]): VerificationReport {
  return {
    schema_version: '0.1',
    report_id: options.reportId,
    state_hash: state,
    base_state_hash: options.base ? stateHash(options.base) : null,
    verifier_version: VERIFIER_VERSION,
    result,
    checks,
  };
}

// Origine dei difetti

/** Identifica un controllo tra due stati. L'appoggio conta per oggetto: cambiare bersaglio non crea un controllo nuovo. */
function key({ check, quantity, entity_ids }: Pick<CheckResult, 'check' | 'quantity' | 'entity_ids'>): string {
  return [check, quantity, ...(check === 'penetration' ? entity_ids : entity_ids.slice(0, 1))].join('|');
}

function origin(check: Pick<CheckResult, 'check' | 'entity_ids' | 'status'>, excess: number, before: Finding | undefined, targets: Target[]): CheckOrigin {
  const subjects = check.check === 'penetration' ? check.entity_ids : check.entity_ids.slice(0, 1);
  if (targets.some((target) => target.check === check.check && subjects.includes(target.entity_id))) return 'targeted';
  if (!before) return 'new';
  if (check.status === 'fail') {
    if (before.status !== 'fail') return 'new';
    if (excess > before.excess + WORSENING_THRESHOLD) return 'worsened';
  }
  return 'inherited';
}

/** Togliere l'oggetto non risolve il difetto, a meno che il compito lo ammetta. */
function removedTargets(scene: Scene, targets: Target[]): CheckResult[] {
  const present = new Set(scene.entities.map(({ id }) => id));
  return targets
    .filter(({ entity_id, removal_allowed }) => !present.has(entity_id) && !removal_allowed)
    .map(({ check, entity_id }) => ({
      check, quantity: 'presence', status: 'fail', origin: 'targeted', entity_ids: [entity_id], measured: null, unit: null,
      detail: 'l’oggetto da correggere è stato rimosso',
    }));
}

function touchedEntities(scene: Scene, base: Scene | undefined): Set<string> {
  const before = new Map(base?.entities.map((entity) => [entity.id, canonicalJson(entity)]));
  return new Set(scene.entities.filter((entity) => before.get(entity.id) !== canonicalJson(entity)).map(({ id }) => id));
}

// Misure

function measure(scene: Scene, { maxEntities, catalog = CLASS_CATALOG, visible = [] }: VerifyOptions): Finding[] {
  const entities = [...scene.entities].sort((a, b) => (a.id < b.id ? -1 : 1));
  const byId = new Map(entities.map((entity) => [entity.id, entity]));
  return [
    ...checkCount(entities, maxEntities),
    ...entities.map((entity) => checkOvershoot(entity, scene)),
    ...entities.map((entity) => checkClass(entity, catalog)),
    ...entities.map((entity) => checkSupport(entity, byId)),
    ...checkPenetrations(entities),
    ...entities.flatMap((entity) => checkScale(entity, catalog)),
    ...visible.map((request) => checkVisibility(request, scene)),
  ];
}

function checkVisibility({ entity_id, camera_id, min = MIN_VISIBLE }: VisibleRequest, { entities, cameras }: Scene): Finding {
  const finding = { check: 'visibility', quantity: 'fraction', entity_ids: [entity_id], allowed: [min, 1], unit: 'ratio' } as const;
  const camera = camera_id === undefined ? cameras[0] : cameras.find(({ id }) => id === camera_id);
  const problem = !camera ? `la camera ${camera_id ?? 'principale'} non c’è` : entities.some(({ id }) => id === entity_id) ? null : `${entity_id} non c’è`;
  if (problem || !camera) return { ...finding, entity_ids: [entity_id], allowed: [min, 1], measured: null, status: 'fail', excess: 1, detail: problem! };
  const measured = Math.round(visibleFraction(entities, entity_id, camera) * 1000) / 1000;
  return { ...finding, entity_ids: [entity_id], allowed: [min, 1], measured, status: measured >= min ? 'pass' : 'fail', excess: Math.max(0, min - measured) };
}

/** Arrotonda a 0,01 mm: sotto quella soglia le misure contengono solo rumore. */
const round = (value: number): number => Math.round(value * 1e5) / 1e5 + 0;

function distanceCheck(check: CheckName, quantity: string, entity_ids: string[], distance: number | null): Finding {
  const measured = distance === null ? null : round(Math.max(0, distance));
  return {
    check, quantity, entity_ids, measured, tolerance: DISTANCE_TOLERANCE, unit: 'm',
    status: measured !== null && measured <= DISTANCE_TOLERANCE ? 'pass' : 'fail',
    excess: measured ?? Infinity,
  };
}

function checkCount(entities: Entity[], limit: number | undefined): Finding[] {
  if (limit === undefined) return [];
  return [{
    check: 'bounds', quantity: 'entity_count', entity_ids: [], measured: entities.length, allowed: [0, limit], unit: 'count',
    status: entities.length <= limit ? 'pass' : 'fail', excess: entities.length,
  }];
}

function checkOvershoot(entity: Entity, { bounds }: Scene): Finding {
  const { min, max } = boundingBox(entity);
  const overshoot = Math.max(...min.map((low, axis) => Math.max(bounds.min[axis]! - low, max[axis]! - bounds.max[axis]!)));
  return distanceCheck('bounds', 'overshoot', [entity.id], overshoot);
}

function checkClass({ id, semantic_class, support }: Entity, catalog: ClassCatalog): Finding {
  const finding = { check: 'class', quantity: 'support_type', entity_ids: [id], measured: null, unit: null } as const;
  const rule = catalog[semantic_class];
  if (!rule) return { ...finding, entity_ids: [id], status: 'not_applicable', excess: 0, detail: `classe non presente nel catalogo: ${semantic_class}` };
  if (rule.allowed_support.includes(support.type)) return { ...finding, entity_ids: [id], status: 'pass', excess: 0 };
  return {
    ...finding, entity_ids: [id], status: 'fail', excess: 1,
    detail: `${semantic_class} ammette appoggio ${rule.allowed_support.join(' o ')}, dichiarato ${support.type}`,
  };
}

function checkSupport(entity: Entity, byId: Map<string, Entity>): Finding {
  if (entity.support.type === 'none') {
    return { check: 'support', quantity: 'gap', status: 'not_applicable', entity_ids: [entity.id], measured: null, unit: 'm', excess: 0 };
  }
  const target = byId.get(entity.support.target_id)!;
  const ids = [entity.id, target.id];
  if (entity.support.type === 'surface') {
    const gap = verticalGap(entity, target);
    if (!gap) return { ...distanceCheck('support', 'gap', ids, null), detail: `${target.id} non sta sotto ${entity.id}` };
    if (!gap.fromAbove) return { ...distanceCheck('support', 'gap', ids, null), detail: `${entity.id} tocca ${target.id} di lato o su un piano troppo inclinato` };
    return withFix(distanceCheck('support', 'gap', ids, gap.distance), entity, 'y', -gap.distance);
  }
  const contact = closestContact(entity, target, 1e4);
  const finding = distanceCheck('support', 'gap', ids, contact?.distance ?? null);
  const axis = contact ? contact.direction.findIndex((part) => Math.abs(part) > 0.9999) : -1;
  return axis < 0 ? finding : withFix(finding, entity, 'xyz'[axis] as Axis, contact!.distance * Math.sign(contact!.direction[axis]!));
}

function withFix(finding: Finding, entity: Entity, axis: Axis, value: number): Finding {
  if (finding.status !== 'fail') return finding;
  const suggested_operation: Operation = { op: 'translate', entity_id: entity.id, axis, value: round(value) };
  return { ...finding, suggested_operation };
}

function checkPenetrations(entities: Entity[]): Finding[] {
  const findings: Finding[] = [];
  entities.forEach((first, index) => {
    for (const second of entities.slice(index + 1)) {
      // Pareti, soffitti e pavimenti si toccano e si incrociano per costruzione.
      if (first.mesh.primitive === 'plane' && second.mesh.primitive === 'plane') continue;
      if (!rests(first, second) && !rests(second, first) && !mayTouch(first, second, DISTANCE_TOLERANCE)) continue;
      const distance = separation(first, second, 0) ?? 0;
      findings.push(distanceCheck('penetration', 'depth', [first.id, second.id], -distance));
    }
  });
  return findings;
}

const rests = ({ support }: Entity, other: Entity): boolean => support.type !== 'none' && support.target_id === other.id;

/** Confronta le dimensioni proprie dell'oggetto, che non cambiano se è ruotato. */
function checkScale(entity: Entity, catalog: ClassCatalog): Finding[] {
  const [x, y, z] = entity.transform.scale;
  const thin = entity.mesh.primitive === 'capsule' ? 0.5 : 1;
  const sizes = { height: entity.mesh.primitive === 'plane' ? 0 : y, footprint: Math.max(x, z) * thin };
  const rule = catalog[entity.semantic_class];
  return (['height', 'footprint'] as const).flatMap((quantity): Finding[] => {
    const measured = round(sizes[quantity]);
    const finding = { check: 'scale', quantity, entity_ids: [entity.id], measured, unit: 'm' } as const;
    if (!rule) return [{ ...finding, entity_ids: [entity.id], status: 'not_applicable', excess: 0 }];
    const allowed = quantity === 'height' ? rule.height_m : rule.footprint_m;
    if (!allowed) return [];
    const excess = Math.max(allowed[0] - measured, measured - allowed[1], 0);
    return [{ ...finding, entity_ids: [entity.id], allowed, status: excess === 0 ? 'pass' : 'fail', excess }];
  });
}
