/**
 * Quanto si vede di un oggetto, con raggi calcolati sulla CPU.
 *
 * Non usa le immagini renderizzate, che possono cambiare da una GPU all'altra: a parità di scena dà
 * lo stesso numero ovunque. Solo somme, prodotti, divisioni e radici.
 */
import { cameraFrame } from './camera.ts';
import { rotationMatrix, sinCosDeg } from './rotation.ts';
import type { Camera, Entity, Vec3 } from './types.ts';

const RAYS = 400;
/** Se meno raggi di così incontrano l'oggetto, è sottile: si infittisce. */
const MIN_HITS = 120;
const MAX_RAYS = 25_600;
const GOLDEN_ANGLE = 137.50776405003785;

const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const subtract = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

/** Distanza lungo il raggio del primo punto dell'oggetto, o `null`. `direction` ha lunghezza 1. */
export function rayHit({ mesh, transform: { position, rotation, scale: [w, h, d] } }: Entity, origin: Vec3, direction: Vec3): number | null {
  const rows = rotationMatrix(rotation);
  const local = (v: Vec3): Vec3 => [rows[0][0] * v[0] + rows[1][0] * v[1] + rows[2][0] * v[2], rows[0][1] * v[0] + rows[1][1] * v[1] + rows[2][1] * v[2], rows[0][2] * v[0] + rows[1][2] * v[1] + rows[2][2] * v[2]];
  const [o, v] = [local(subtract(origin, position)), local(direction)];
  switch (mesh.primitive) {
    case 'cube': return slab(o, v, [w / 2, h / 2, d / 2]);
    case 'sphere': return ball(o, v, w / 2);
    case 'cylinder': return tube(o, v, w / 2, h / 2, true);
    case 'capsule': {
      const [radius, half] = [w / 4, h / 4];
      return nearest([tube(o, v, radius, half, false), ball([o[0], o[1] - half, o[2]], v, radius), ball([o[0], o[1] + half, o[2]], v, radius)]);
    }
    case 'plane': {
      // Una faccia sola: da dietro non si vede, così una stanza si può guardare da fuori.
      if (v[1] >= 0) return null;
      const distance = -o[1] / v[1];
      return distance >= 0 && Math.abs(o[0] + v[0] * distance) <= w / 2 && Math.abs(o[2] + v[2] * distance) <= d / 2 ? distance : null;
    }
  }
}

const nearest = (distances: (number | null)[]): number | null => distances.reduce<number | null>((best, distance) => (distance !== null && (best === null || distance < best) ? distance : best), null);

function slab(o: Vec3, v: Vec3, half: Vec3): number | null {
  let [enter, leave] = [-Infinity, Infinity];
  for (const axis of [0, 1, 2] as const) {
    if (v[axis] === 0) {
      if (Math.abs(o[axis]) > half[axis]) return null;
      continue;
    }
    const [a, b] = [(-half[axis] - o[axis]) / v[axis], (half[axis] - o[axis]) / v[axis]];
    enter = Math.max(enter, Math.min(a, b));
    leave = Math.min(leave, Math.max(a, b));
  }
  return enter <= leave && enter >= 0 ? enter : null;
}

function ball(o: Vec3, v: Vec3, radius: number): number | null {
  const b = dot(o, v);
  const delta = b * b - (dot(o, o) - radius * radius);
  if (delta < 0) return null;
  const distance = -b - Math.sqrt(delta);
  return distance >= 0 ? distance : null;
}

/** Superficie laterale di un cilindro lungo Y, con o senza le due basi. */
function tube(o: Vec3, v: Vec3, radius: number, half: number, capped: boolean): number | null {
  const found: (number | null)[] = [];
  const a = v[0] * v[0] + v[2] * v[2];
  if (a > 0) {
    const b = o[0] * v[0] + o[2] * v[2];
    const delta = b * b - a * (o[0] * o[0] + o[2] * o[2] - radius * radius);
    if (delta >= 0) {
      const distance = (-b - Math.sqrt(delta)) / a;
      if (distance >= 0 && Math.abs(o[1] + v[1] * distance) <= half) found.push(distance);
    }
  }
  if (capped && v[1] !== 0) {
    const distance = ((v[1] > 0 ? -half : half) - o[1]) / v[1];
    const [x, z] = [o[0] + v[0] * distance, o[2] + v[2] * distance];
    if (distance >= 0 && x * x + z * z <= radius * radius) found.push(distance);
  }
  return nearest(found);
}

/** Raggio della sfera che contiene l'oggetto, attorno alla sua posizione. */
function boundingRadius({ mesh, transform: { scale: [w, h, d] } }: Entity): number {
  switch (mesh.primitive) {
    case 'cube': return Math.sqrt(w * w + h * h + d * d) / 2;
    case 'plane': return Math.sqrt(w * w + d * d) / 2;
    case 'cylinder': return Math.sqrt(w * w + h * h) / 2;
    case 'sphere': case 'capsule': return h / 2;
  }
}

/**
 * Quota della sagoma dell'oggetto che si vede dalla camera, da 0 a 1.
 *
 * La sagoma è quella che si vedrebbe senza ostacoli e senza bordi: ciò che è coperto, fuori
 * dall'inquadratura o troppo lontano conta come non visto.
 */
export function visibleFraction(entities: Entity[], entityId: string, camera: Camera): number {
  const target = entities.find(({ id }) => id === entityId);
  if (!target) return 0;
  const others = entities.filter((entity) => entity !== target);
  const frame = cameraFrame(camera);
  for (let rays = RAYS; ; rays *= 4) {
    let [total, seen] = [0, 0];
    for (const direction of towards(target, camera.position, rays)) {
      const distance = rayHit(target, camera.position, direction);
      if (distance === null) continue;
      total++;
      const depth = dot(direction, frame.forward);
      if (depth <= 0 || distance * depth < camera.near || distance * depth > camera.far) continue;
      if (Math.abs(dot(direction, frame.right)) > frame.slope * depth || Math.abs(dot(direction, frame.up)) > frame.slope * depth) continue;
      // Come nel renderer, ciò che sta più vicino di `near` non copre nulla.
      const covered = others.some((other) => { const at = rayHit(other, camera.position, direction); return at !== null && at < distance && at * depth >= camera.near; });
      if (!covered) seen++;
    }
    if (total >= MIN_HITS || rays >= MAX_RAYS) return total === 0 ? 0 : seen / total;
  }
}

/** Direzioni distribuite in modo uniforme sul cono che contiene l'oggetto, o su tutta la sfera se la camera ci è dentro. */
function* towards(target: Entity, from: Vec3, count: number): Generator<Vec3> {
  const [radius, offset] = [boundingRadius(target), subtract(target.transform.position, from)];
  const distance = Math.sqrt(dot(offset, offset));
  const inside = distance <= radius * 1.001;
  const axis: Vec3 = distance > 0 ? [offset[0] / distance, offset[1] / distance, offset[2] / distance] : [0, 0, 1];
  const side = Math.abs(axis[1]) < 0.9 ? [axis[2], 0, -axis[0]] as Vec3 : [0, -axis[2], axis[1]] as Vec3;
  const length = Math.sqrt(dot(side, side));
  const u: Vec3 = [side[0] / length, side[1] / length, side[2] / length];
  const w: Vec3 = [axis[1] * u[2] - axis[2] * u[1], axis[2] * u[0] - axis[0] * u[2], axis[0] * u[1] - axis[1] * u[0]];
  const edge = inside ? -1 : Math.sqrt(1 - (radius / distance) ** 2);
  for (let index = 0; index < count; index++) {
    // Altezze equidistanti su una calotta coprono aree uguali.
    const along = 1 - ((index + 0.5) / count) * (1 - edge);
    const across = Math.sqrt(Math.max(0, 1 - along * along));
    const [sin, cos] = sinCosDeg((index * GOLDEN_ANGLE) % 360);
    yield [0, 1, 2].map((k) => axis[k]! * along + (u[k]! * cos + w[k]! * sin) * across) as Vec3;
  }
}
