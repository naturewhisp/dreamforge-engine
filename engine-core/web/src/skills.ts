import { boundingBox, verticalGap } from './geometry.ts';
import type { PlaceOnSurfaceArgs, Scene, SimpleOperation, Vec3 } from './types.ts';

export class SkillError extends Error {}

const CLEARANCE = 1;

/** Fa scendere l'oggetto dall'alto fino a toccare la superficie. */
export function placeOnSurface(scene: Scene, args: PlaceOnSurfaceArgs): SimpleOperation[] {
  const find = (id: string) => {
    const found = scene.entities.find((candidate) => candidate.id === id);
    if (!found) throw new SkillError(`entità inesistente: ${id}`);
    return found;
  };
  const entity = find(args.entity_id);
  const surface = find(args.surface_id);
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
