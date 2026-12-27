import { createHash } from 'node:crypto';
import { canonicalQuaternion, quantize } from './numbers.ts';
import type { Scene, StateHash } from './types.ts';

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
  return sha256(state);
}

export const sha256 = (text: string): StateHash => `sha256:${createHash('sha256').update(text).digest('hex')}`;

/** Vero se due valori hanno la stessa forma canonica: differenze sotto il milionesimo non contano. */
export const canonicalEqual = (a: unknown, b: unknown): boolean => canonicalJson(a) === canonicalJson(b);
