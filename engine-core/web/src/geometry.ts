import RAPIER, { type Shape } from '@dimforge/rapier3d-deterministic-compat';
import { rotateVector, rotationMatrix } from './rotation.ts';
import type { Entity, Quaternion, Vec3 } from './types.ts';

await RAPIER.init();

/** Spessore del solido dietro la faccia di un `plane` (contratti, §1.1). */
const PLANE_THICKNESS = 1;
/** Oltre questa inclinazione una superficie non regge un oggetto: coseno di 45 gradi. */
const MIN_SUPPORT_NORMAL_Y = Math.SQRT1_2;
const MAX_CAST_DISTANCE = 4000;
const MAX_CAST_STEPS = 64;
/** Distanza residua entro cui un contatto è considerato vero. */
const CONTACT_CONFIRMATION = 1e-3;
/** Quanto si abbassa l'oggetto per capire se il contatto lo regge. */
const PROBE_DEPTH = 2e-3;

export interface Box { min: Vec3; max: Vec3 }

export interface VerticalGap {
  distance: number;
  /** Falso se il contatto avviene su un fianco e non sulla faccia superiore. */
  fromAbove: boolean;
}

const vector = ([x, y, z]: Vec3) => ({ x, y, z });
const quaternion = ([x, y, z, w]: Quaternion) => ({ x, y, z, w });
const STILL = vector([0, 0, 0]);
const DOWN = vector([0, -1, 0]);

interface Solid {
  shape: Shape;
  position: Vec3;
  /**
   * Raggio da aggiungere attorno a `shape`. Una capsula è trattata come un segmento con un raggio:
   * la forma nativa di Rapier dà errori fino a 7 mm, questa li riduce sotto 1 mm.
   */
  radius: number;
}

function solid({ mesh, transform }: Entity): Solid {
  const { position, rotation, scale: [x, y, z] } = transform;
  switch (mesh.primitive) {
    case 'cube':
      return { shape: new RAPIER.Cuboid(x / 2, y / 2, z / 2), position, radius: 0 };
    case 'sphere':
      return { shape: new RAPIER.Ball(x / 2), position, radius: 0 };
    case 'cylinder':
      return { shape: new RAPIER.Cylinder(y / 2, x / 2), position, radius: 0 };
    case 'capsule':
      return { shape: new RAPIER.Segment(vector([0, -y / 4, 0]), vector([0, y / 4, 0])), position, radius: x / 4 };
    case 'plane': {
      const behind = rotateVector(rotation, [0, -PLANE_THICKNESS / 2, 0]);
      const center = position.map((value, axis) => value + behind[axis]!) as Vec3;
      return { shape: new RAPIER.Cuboid(x / 2, PLANE_THICKNESS / 2, z / 2), position: center, radius: 0 };
    }
  }
}

/**
 * Quanto può scendere `entity` prima di toccare `target`. `null` se non lo incontra.
 *
 * Alterna proiezioni verso il basso e misure della distanza effettiva, perché la sola proiezione
 * può segnalare un contatto con un oggetto mancato per pochi millimetri.
 */
export function verticalGap(entity: Entity, target: Entity): VerticalGap | null {
  const [a, b] = [solid(entity), solid(target)];
  const [rotationA, rotationB] = [quaternion(entity.transform.rotation), quaternion(target.transform.rotation)];
  const radius = a.radius + b.radius;
  const lowered = (distance: number) => vector([a.position[0], a.position[1] - distance, a.position[2]]);
  const clearanceAt = (distance: number): number => {
    const contact = a.shape.contactShape(lowered(distance), rotationA, b.shape, vector(b.position), rotationB, radius + 1);
    return contact ? contact.distance - radius : 1;
  };

  const [box, targetBox] = [boundingBox(entity), solidBox(target)];
  const overlaps = ([0, 2] as const).every((axis) => box.min[axis] <= targetBox.max[axis] && targetBox.min[axis] <= box.max[axis]);
  if (!overlaps) return null;

  let distance = 0;
  for (let step = 0; step < MAX_CAST_STEPS && box.max[1] - distance >= targetBox.min[1]; step++) {
    const clearance = clearanceAt(distance);
    if (clearance <= CONTACT_CONFIRMATION) {
      // Scendendo ancora di poco ci si avvicina solo se il contatto è sotto, non se è di lato.
      // La normale di contatto non è affidabile quando le superfici si sfiorano esattamente.
      const approach = clearance - clearanceAt(distance + PROBE_DEPTH);
      return { distance: Math.max(0, distance + clearance), fromAbove: approach >= PROBE_DEPTH * MIN_SUPPORT_NORMAL_Y };
    }
    const hit = a.shape.castShape(lowered(distance), rotationA, DOWN, b.shape, vector(b.position), rotationB, STILL, radius, MAX_CAST_DISTANCE, true);
    // La distanza minima è sempre un passo sicuro: serve se la proiezione non avanza o se manca
    // un oggetto che invece c'è, cosa che capita di rado con le forme tonde.
    distance += Math.max(hit?.time_of_impact ?? 0, clearance);
  }
  return null;
}

export interface Contact {
  /** Negativa se gli oggetti si compenetrano. */
  distance: number;
  /** Verso in cui sta il secondo oggetto rispetto al primo. */
  direction: Vec3;
}

/** Punto di massima vicinanza tra due oggetti. `null` se distano più di `margin`. */
export function closestContact(first: Entity, second: Entity, margin: number): Contact | null {
  const [a, b] = [solid(first), solid(second)];
  const contact = a.shape.contactShape(
    vector(a.position), quaternion(first.transform.rotation),
    b.shape, vector(b.position), quaternion(second.transform.rotation),
    margin + a.radius + b.radius,
  );
  if (!contact) return null;
  const { x, y, z } = contact.normal1;
  return { distance: contact.distance - a.radius - b.radius, direction: [x, y, z] };
}

/** Distanza minima tra due oggetti, negativa se si compenetrano. `null` se supera `margin`. */
export function separation(first: Entity, second: Entity, margin: number): number | null {
  return closestContact(first, second, margin)?.distance ?? null;
}

/** Vero se gli ingombri dei due solidi distano al massimo `margin` su ogni asse. */
export function mayTouch(first: Entity, second: Entity, margin: number): boolean {
  const [a, b] = [solidBox(first), solidBox(second)];
  return a.min.every((low, axis) => low <= b.max[axis]! + margin && b.min[axis]! <= a.max[axis]! + margin);
}

/** Come `boundingBox`, ma per un `plane` comprende il solido dietro la faccia. */
function solidBox(entity: Entity): Box {
  const face = boundingBox(entity);
  if (entity.mesh.primitive !== 'plane') return face;
  const depth = rotateVector(entity.transform.rotation, [0, -PLANE_THICKNESS, 0]);
  return {
    min: face.min.map((value, axis) => value + Math.min(0, depth[axis]!)) as Vec3,
    max: face.max.map((value, axis) => value + Math.max(0, depth[axis]!)) as Vec3,
  };
}

/** Ingombro allineato agli assi del mondo. Un `plane` conta solo per la sua faccia visibile. */
export function boundingBox({ mesh, transform }: Entity): Box {
  const { position, rotation, scale: [x, y, z] } = transform;
  const half = rotationMatrix(rotation).map((row) => {
    const [rx, ry, rz] = row;
    switch (mesh.primitive) {
      case 'cube':
        return Math.abs(rx) * (x / 2) + Math.abs(ry) * (y / 2) + Math.abs(rz) * (z / 2);
      case 'plane':
        return Math.abs(rx) * (x / 2) + Math.abs(rz) * (z / 2);
      case 'sphere':
        return x / 2;
      case 'cylinder':
        return Math.abs(ry) * (y / 2) + Math.sqrt(Math.max(0, 1 - ry * ry)) * (x / 2);
      case 'capsule':
        return Math.abs(ry) * (y / 4) + x / 4;
    }
  }) as Vec3;
  return {
    min: position.map((value, axis) => value - half[axis]!) as Vec3,
    max: position.map((value, axis) => value + half[axis]!) as Vec3,
  };
}
