import { canonicalQuaternion } from './canonical.ts';
import type { Axis, Quaternion, Vec3 } from './types.ts';

/**
 * Seno e coseno di un angolo in gradi.
 *
 * Usa solo somme, prodotti e divisioni, che IEEE 754 definisce in modo esatto: il risultato è
 * lo stesso su ogni piattaforma, mentre `Math.sin` e `Math.cos` non lo garantiscono.
 */
export function sinCosDeg(degrees: number): [sin: number, cos: number] {
  const turns = Math.round(degrees / 90);
  const x = ((degrees - turns * 90) * Math.PI) / 180;
  const x2 = x * x;
  let sin = 1;
  for (let n = 18; n >= 2; n -= 2) sin = 1 - (sin * x2) / (n * (n + 1));
  sin *= x;
  let cos = 1;
  for (let n = 18; n >= 2; n -= 2) cos = 1 - (cos * x2) / (n * (n - 1));
  const quadrants: [number, number][] = [[sin, cos], [cos, -sin], [-sin, -cos], [-cos, sin]];
  const [s, c] = quadrants[((turns % 4) + 4) % 4]!;
  return [s + 0, c + 0];
}

/** Ruota attorno a un asse del mondo. Il risultato è normalizzato e quantizzato. */
export function rotateWorld(rotation: Quaternion, axis: Axis, degrees: number): Quaternion {
  const [sin, cos] = sinCosDeg(degrees / 2);
  const [ax, ay, az] = [axis === 'x' ? sin : 0, axis === 'y' ? sin : 0, axis === 'z' ? sin : 0];
  const [bx, by, bz, bw] = rotation;
  const product = [
    cos * bx + ax * bw + ay * bz - az * by,
    cos * by - ax * bz + ay * bw + az * bx,
    cos * bz + ax * by - ay * bx + az * bw,
    cos * bw - ax * bx - ay * by - az * bz,
  ];
  const length = Math.sqrt(product.reduce((sum, value) => sum + value * value, 0));
  return canonicalQuaternion(product.map((value) => value / length) as Quaternion);
}

/** Matrice di rotazione, per righe. */
export function rotationMatrix([x, y, z, w]: Quaternion): [Vec3, Vec3, Vec3] {
  return [
    [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
    [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
    [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)],
  ];
}

export function rotateVector(rotation: Quaternion, vector: Vec3): Vec3 {
  return rotationMatrix(rotation).map((row) => row[0] * vector[0] + row[1] * vector[1] + row[2] * vector[2]) as Vec3;
}
