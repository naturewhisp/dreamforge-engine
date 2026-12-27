import { boundingBox, closestContact, mayTouch, separation, verticalGap } from './geometry.ts';
import { rotationMatrix, sinCosDeg } from './rotation.ts';
import { DISTANCE_TOLERANCE } from './tolerance.ts';
import type { Entity, PlaceOnSurfaceArgs, ResolvePenetrationArgs, Scene, SimpleOperation, SkillCall, Vec3 } from './types.ts';

export class SkillError extends Error {}

const CLEARANCE = 1;

/** Espande una skill in operazioni semplici. */
export function runSkill(scene: Scene, call: SkillCall): SimpleOperation[] {
  switch (call.skill_id) {
    case 'place_on_surface': return placeOnSurface(scene, call.args);
    case 'resolve_penetration': return resolvePenetration(scene, call.args);
  }
}

function find(scene: Scene, id: string): Entity {
  const found = scene.entities.find((candidate) => candidate.id === id);
  if (!found) throw new SkillError(`entità inesistente: ${id}`);
  return found;
}

/** Fa scendere l'oggetto dall'alto fino a toccare la superficie. */
export function placeOnSurface(scene: Scene, args: PlaceOnSurfaceArgs): SimpleOperation[] {
  const entity = find(scene, args.entity_id);
  const surface = find(scene, args.surface_id);
  const [x, y, z] = entity.transform.position;
  const belowCenter = y - boundingBox(entity).min[1];
  const start: Vec3 = [args.x ?? x, boundingBox(surface).max[1] + belowCenter + CLEARANCE, args.z ?? z];
  const gap = verticalGap({ ...entity, transform: { ...entity.transform, position: start } }, surface);
  if (!gap) throw new SkillError(`${args.surface_id} non sta sotto il punto scelto`);
  if (!gap.fromAbove) throw new SkillError(`${args.surface_id} è troppo inclinata in quel punto`);
  return [
    { op: 'set_position', entity_id: entity.id, value: [start[0], start[1] - gap.distance, start[2]] },
    { op: 'set_support', entity_id: entity.id, support: { type: 'surface', target_id: surface.id } },
  ];
}

/** Spazio che resta tra i due oggetti dopo averli separati. */
const MARGIN = 0.001;
/** Una ogni 4 gradi: con meno, tra oggetti fitti, si perdono i varchi stretti. */
const DIRECTIONS = 90;
const BISECTION_STEPS = 40;

/**
 * Separa due oggetti con lo spostamento più breve che non crea altri difetti.
 *
 * Se l'oggetto è affondato nel proprio appoggio risale. Altrimenti prova più direzioni, dalla più
 * corta: scarta quelle in cui urterebbe qualcos'altro, perderebbe l'appoggio o uscirebbe dai limiti.
 * Ciò che poggia sull'oggetto si sposta con lui.
 */
function resolvePenetration(scene: Scene, { entity_id, other_id }: ResolvePenetrationArgs): SimpleOperation[] {
  const [entity, other] = [find(scene, entity_id), find(scene, other_id)];
  if ((separation(entity, other, 0) ?? 0) >= 0) throw new SkillError(`${entity_id} e ${other_id} non si compenetrano`);
  if (restsOn(entity, other) && entity.support.type === 'surface') return placeOnSurface(scene, { entity_id, surface_id: other_id });
  const group = carried(scene, entity);
  if (group.includes(other)) throw new SkillError(`${other_id} poggia su ${entity_id}: va spostato lui`);

  const others = scene.entities.filter((candidate) => !group.includes(candidate));
  const options = directions(entity, other)
    .map((direction) => ({ direction, distance: escape(entity, other, direction) }))
    .sort((a, b) => a.distance - b.distance);
  for (const { direction, distance } of options) {
    const shift = direction.map((part) => part * distance) as Vec3;
    if (!isFree(scene, group, others, shift)) continue;
    return group.flatMap(({ id }) => (['x', 'y', 'z'] as const).flatMap((axis, index): SimpleOperation[] => (shift[index] === 0 ? [] : [{ op: 'translate', entity_id: id, axis, value: shift[index]! }])));
  }
  throw new SkillError(`attorno a ${other_id} non c’è posto per ${entity_id}`);
}

const restsOn = ({ support }: Entity, other: Entity): boolean => support.type !== 'none' && support.target_id === other.id;
const moved = (entity: Entity, shift: Vec3): Entity => ({ ...entity, transform: { ...entity.transform, position: entity.transform.position.map((value, axis) => value + shift[axis]!) as Vec3 } });

/** L'oggetto e tutto ciò che, direttamente o no, poggia su di lui. */
function carried(scene: Scene, entity: Entity): Entity[] {
  const group = [entity];
  for (const member of group) group.push(...scene.entities.filter((candidate) => restsOn(candidate, member) && !group.includes(candidate)));
  return group;
}

/** Direzioni da provare: un giro completo, le facce dei due oggetti, la linea tra i centri, su e giù. */
function directions(entity: Entity, other: Entity): Vec3[] {
  const around = Array.from({ length: DIRECTIONS }, (_, index): Vec3 => {
    const [sin, cos] = sinCosDeg((index * 360) / DIRECTIONS);
    return [cos, 0, sin];
  });
  const [ex, , ez] = entity.transform.position;
  const [ox, , oz] = other.transform.position;
  const faces = [entity, other].flatMap(({ transform }) => [0, 2].flatMap((axis) => {
    const rows = rotationMatrix(transform.rotation);
    const [x, z] = [rows[0][axis]!, rows[2][axis]!];
    return [[x, 0, z], [-x, 0, -z]] as Vec3[];
  }));
  const slanted = [...faces, [ex - ox, 0, ez - oz] as Vec3].flatMap(([x, , z]): Vec3[] => {
    const length = Math.sqrt(x * x + z * z);
    return length < 1e-6 ? [] : [[x / length, 0, z / length]];
  });
  return [...around, ...slanted, [0, 1, 0], [0, -1, 0]];
}

/** Quanto spostarsi in una direzione per lasciare `MARGIN` tra i due oggetti. */
function escape(entity: Entity, other: Entity, direction: Vec3): number {
  const clear = (distance: number) => (separation(moved(entity, direction.map((part) => part * distance) as Vec3), other, MARGIN * 2) ?? Infinity) >= MARGIN;
  // A questa distanza gli ingombri sono di certo separati lungo la direzione.
  const [a, b] = [boundingBox(entity), boundingBox(other)];
  const reach = (box: typeof a, sign: 1 | -1) => direction.reduce((sum, part, axis) => sum + part * (part * sign > 0 ? box.max[axis]! : box.min[axis]!), 0);
  let [low, high] = [0, reach(b, 1) - reach(a, -1) + (other.mesh.primitive === 'plane' ? 1 : 0) + MARGIN * 2];
  for (let step = 0; step < BISECTION_STEPS && high - low > 1e-7; step++) {
    const middle = (low + high) / 2;
    if (clear(middle)) high = middle;
    else low = middle;
  }
  return high;
}

/** Vero se, spostando il gruppo, nessun difetto nasce o peggiora. */
function isFree({ bounds }: Scene, group: Entity[], others: Entity[], shift: Vec3): boolean {
  const depth = (a: Entity, b: Entity) => (mayTouch(a, b, 0) ? Math.max(0, -(separation(a, b, 0) ?? 0)) : 0);
  const outside = (entity: Entity) => {
    const { min, max } = boundingBox(entity);
    return Math.max(0, ...min.map((low, axis) => Math.max(bounds.min[axis]! - low, max[axis]! - bounds.max[axis]!)));
  };
  return group.every((before) => {
    const after = moved(before, shift);
    if (outside(after) > Math.max(DISTANCE_TOLERANCE, outside(before))) return false;
    return others.every((other) => {
      if (restsOn(before, other) && holds(before, other) && !holds(after, other)) return false;
      return depth(after, other) <= Math.max(DISTANCE_TOLERANCE, depth(before, other) + 1e-6);
    });
  });
}

/** Vero se l'appoggio dichiarato regge davvero, con la stessa tolleranza del verificatore. */
function holds(entity: Entity, target: Entity): boolean {
  if (entity.support.type === 'attached') return (closestContact(entity, target, DISTANCE_TOLERANCE * 2)?.distance ?? Infinity) <= DISTANCE_TOLERANCE;
  const gap = verticalGap(entity, target);
  return gap !== null && gap.fromAbove && gap.distance <= DISTANCE_TOLERANCE;
}
