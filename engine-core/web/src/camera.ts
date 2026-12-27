/** Geometria delle camere, uguale per i raggi sulla CPU e per il renderer. Le immagini sono quadrate. */
import { sinCosDeg } from './rotation.ts';
import type { Camera, Vec3 } from './types.ts';

export interface CameraFrame {
  right: Vec3;
  up: Vec3;
  forward: Vec3;
  /** Tangente di metà campo visivo, uguale in orizzontale e in verticale. */
  slope: number;
}

const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const normalize = (v: Vec3): Vec3 => {
  const length = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]);
  return [v[0] / length, v[1] / length, v[2] / length];
};

export function cameraFrame({ position, target, fov_y_deg }: Camera): CameraFrame {
  const forward = normalize([target[0] - position[0], target[1] - position[1], target[2] - position[2]]);
  // Guardando dritto in giù o in su, l'alto dell'immagine è verso -Z.
  const vertical = Math.abs(forward[1]) > 0.9999;
  const right = normalize(cross(forward, vertical ? [0, 0, -1] : [0, 1, 0]));
  const [sin, cos] = sinCosDeg(fov_y_deg / 2);
  return { right, up: cross(right, forward), forward, slope: sin / cos };
}
