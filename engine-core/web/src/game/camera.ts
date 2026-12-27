/** La telecamera di gioco: dietro e sopra chi gioca, rivolta nella direzione di marcia. */
import type { Camera, Vec3 } from '../types.ts';

export const CAMERA = { distance: 7, height: 3.6, fov_y_deg: 58, ahead: 2.5, eye: 0.9 } as const;

/** Che cosa inquadra il gioco quando i piedi sono in `feet` e si va verso `heading`. */
export function gameCamera(id: string, feet: Vec3, [hx, hz]: [number, number]): Camera {
  return {
    id, fov_y_deg: CAMERA.fov_y_deg, near: 0.1, far: 400,
    position: [feet[0] - hx * CAMERA.distance, feet[1] + CAMERA.height, feet[2] - hz * CAMERA.distance],
    target: [feet[0] + hx * CAMERA.ahead, feet[1] + CAMERA.eye, feet[2] + hz * CAMERA.ahead],
  };
}
