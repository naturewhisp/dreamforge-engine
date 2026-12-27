import { readFileSync } from 'node:fs';
import type { Entity, Scene } from '../src/types.ts';

const path = new URL('../../../contracts/examples/scene/valid/floating_chair.json', import.meta.url);

/** La scena di riferimento della documentazione: una sedia sospesa a 0,35 m. */
export const floatingChair = (): Scene => JSON.parse(readFileSync(path, 'utf8'));

export function entity(scene: Scene, id: string): Entity {
  const found = scene.entities.find((candidate) => candidate.id === id);
  if (!found) throw new Error(`entità assente nel test: ${id}`);
  return found;
}

/** Scatola con la base alla quota indicata. */
export function box(id: string, size: [number, number, number], base: [number, number, number], over: Partial<Entity> = {}): Entity {
  return {
    id,
    semantic_class: 'crate',
    mesh: { primitive: 'cube' },
    transform: { position: [base[0], base[1] + size[1] / 2, base[2]], rotation: [0, 0, 0, 1], scale: size },
    material_id: 'mat_wood',
    body: 'dynamic',
    support: { type: 'surface', target_id: 'floor_01' },
    ...over,
  };
}

/** Scena con il solo pavimento, più le entità indicate. */
export function room(...entities: Entity[]): Scene {
  const scene = floatingChair();
  scene.entities = [entity(scene, 'floor_01'), ...entities];
  return scene;
}
