import { createHash } from 'node:crypto';
import type { Quaternion, Scene, StateHash } from './types.ts';

/** Arrotonda a 6 decimali. Lo zero negativo diventa zero. */
export function quantize(value: number): number {
  return Math.floor(value * 1e6 + 0.5) / 1e6 + 0;
}

/** Quantizza e fissa il segno: `q` e `-q` sono la stessa rotazione. */
export function canonicalQuaternion(rotation: Quaternion): Quaternion {
  const [x, y, z, w] = rotation.map(quantize) as Quaternion;
  const leading = [w, x, y, z].find((value) => value !== 0) ?? 0;
  return leading < 0 ? ([-x + 0, -y + 0, -z + 0, -w + 0] as Quaternion) : [x, y, z, w];
}

/** JSON canonico secondo RFC 8785, con i numeri quantizzati. */
export function canonicalJson(value: unknown): string {
  if (typeof value === 'number') return JSON.stringify(quantize(value));
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (value !== null && typeof value === 'object') {
    const fields = Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1));
    return `{${fields.map(([key, field]) => `${JSON.stringify(key)}:${canonicalJson(field)}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

const byId = <T extends { id: string }>(items: T[]): T[] => [...items].sort((a, b) => (a.id < b.id ? -1 : 1));

export function stateHash(scene: Scene): StateHash {
  const state = canonicalJson({
    schema_version: scene.schema_version,
    seed: scene.seed,
    bounds: scene.bounds,
    environment: scene.environment,
    materials: byId(scene.materials),
    entities: byId(scene.entities).map((entity) => ({
      ...entity,
      transform: { ...entity.transform, rotation: canonicalQuaternion(entity.transform.rotation) },
    })),
    lights: byId(scene.lights),
    cameras: byId(scene.cameras),
  });
  return `sha256:${createHash('sha256').update(state).digest('hex')}`;
}
