import type { Quaternion } from './types.ts';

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
