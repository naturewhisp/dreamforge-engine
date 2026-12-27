/** Le inquadrature degli snapshot. Dipendono solo dalla scena, quindi si ripetono sempre uguali. */
import { boundingBox } from '../geometry.ts';
import type { EdgeReport } from '../game/playtest.ts';
import { gameCamera } from '../game/camera.ts';
import { sinCosDeg } from '../rotation.ts';
import type { Camera, Scene, Vec3 } from '../types.ts';

export const SNAPSHOT_SIZE = 512;
const FOV = 50;
/** Aria attorno alla scena, perché nulla tocchi il bordo. */
const PADDING = 1.08;
const PLAY_VIEWS = 4;

const round = (value: number): number => Math.round(value * 1e6) / 1e6 + 0;
const tidy = (camera: Camera): Camera => ({ ...camera, position: camera.position.map(round) as Vec3, target: camera.target.map(round) as Vec3, near: round(camera.near), far: round(camera.far) });

/**
 * La camera principale più due generate: dall'alto e d'angolo. Inquadrano ciò che la scena contiene
 * e non `bounds`, che in un livello può essere molto più grande.
 */
export function standardViews(scene: Scene): Camera[] {
  const boxes = scene.entities.map(boundingBox);
  const min = [0, 1, 2].map((axis) => Math.min(...boxes.map((box) => box.min[axis]!))) as Vec3;
  const max = [0, 1, 2].map((axis) => Math.max(...boxes.map((box) => box.max[axis]!))) as Vec3;
  const center = min.map((low, axis) => (low + max[axis]!) / 2) as Vec3;
  const [sin, cos] = sinCosDeg(FOV / 2);

  const half = Math.max(max[0] - min[0], max[2] - min[2], 1) / 2;
  const above = max[1] + (half * PADDING * cos) / sin;
  const top: Camera = { id: 'std_top', position: [center[0], above, center[2]], target: center, fov_y_deg: FOV, near: Math.max(0.05, (above - max[1]) / 2), far: above - min[1] + 1 };

  const radius = Math.max(Math.hypot(max[0] - min[0], max[1] - min[1], max[2] - min[2]) / 2, 0.5) * PADDING;
  const distance = radius / sin;
  const [dx, dy, dz] = [0.61, 0.5, 0.614];
  const corner: Camera = {
    id: 'std_corner', position: [center[0] + dx * distance, center[1] + dy * distance, center[2] + dz * distance], target: center, fov_y_deg: FOV,
    near: Math.max(0.05, (distance - radius) / 2), far: distance + radius * 1.5,
  };
  return [...scene.cameras.slice(0, 1), tidy(top), tidy(corner)];
}

/** In un livello servono anche gli occhi di chi gioca: alcune viste distribuite lungo il percorso, ultima compresa. */
export function levelViews(scene: Scene, edges: Pick<EdgeReport, 'start' | 'heading'>[]): Camera[] {
  const count = Math.min(PLAY_VIEWS, edges.length);
  const chosen = Array.from({ length: count }, (_, index) => edges[count === 1 ? edges.length - 1 : Math.round((index * (edges.length - 1)) / (count - 1))]!);
  return [...standardViews(scene), ...chosen.map(({ start, heading }, index) => tidy(gameCamera(`std_play_${index + 1}`, start, heading)))];
}
