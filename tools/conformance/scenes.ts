/**
 * Le 20 scene di base del set sintetico.
 *
 * Le posizioni sono calcolate qui, con semplice aritmetica: questo file non usa né la geometria
 * né il verificatore dell'engine, altrimenti il set confermerebbe i suoi stessi errori.
 */
import type { Camera, Entity, Material, Primitive, Quaternion, Scene, Vec3 } from '../../engine-core/web/src/types.ts';

export interface BaseScene {
  scene: Scene;
  /** Oggetto su cui si inseriscono gli errori: nulla poggia su di esso e attorno ha spazio per crescere. */
  subject: string;
  /** Oggetto sullo stesso appoggio, con nulla sopra, contro cui si sposta `subject` per farli compenetrare. */
  neighbour: string;
  /** Oggetto su cui `subject` non sta: serve a dichiarare un appoggio falso. */
  elsewhere: string;
}

const round = (value: number): number => Math.round(value * 1e6) / 1e6 + 0;
const CEILING_HEIGHT = 3;
const WALL_X = -3;

interface Placement { on?: string; x?: number; z?: number; yaw?: number }

class Builder {
  readonly entities: Entity[] = [];

  constructor() {
    this.plane('floor_01', 'floor', [0, 0, 0], [0, 0, 0, 1], [6, 1, 6]);
  }

  private plane(id: string, semantic_class: string, position: Vec3, rotation: Quaternion, scale: Vec3): void {
    this.entities.push({
      id, semantic_class, mesh: { primitive: 'plane' }, transform: { position, rotation, scale },
      material_id: 'mat_plain', body: 'static', support: { type: 'none' },
    });
  }

  ceiling(): this {
    this.plane('ceiling_01', 'ceiling', [0, CEILING_HEIGHT, 0], [1, 0, 0, 0], [6, 1, 6]);
    return this;
  }

  /** Parete a sinistra, con la normale verso la stanza (+X). */
  wall(): this {
    this.plane('wall_01', 'wall', [WALL_X, CEILING_HEIGHT / 2, 0], [0, 0, -0.707107, 0.707107], [CEILING_HEIGHT, 1, 6]);
    return this;
  }

  private top(id: string): number {
    const target = this.entities.find((entity) => entity.id === id)!;
    return target.mesh.primitive === 'plane' ? 0 : target.transform.position[1] + target.transform.scale[1] / 2;
  }

  /** Oggetto in piedi, con la base esattamente sulla cima del suo appoggio. */
  put(primitive: Primitive, id: string, semantic_class: string, size: Vec3, { on = 'floor_01', x = 0, z = 0, yaw = 0 }: Placement = {}): this {
    const half = (yaw * Math.PI) / 360;
    this.entities.push({
      id, semantic_class, mesh: { primitive },
      transform: { position: [x, round(this.top(on) + size[1] / 2), z], rotation: [0, round(Math.sin(half)), 0, round(Math.cos(half))], scale: size },
      material_id: 'mat_plain', body: 'dynamic', support: { type: 'surface', target_id: on },
    });
    return this;
  }

  /** Cilindro coricato lungo X: tocca con il fianco, quindi il centro sta a un raggio di altezza. */
  lay(id: string, semantic_class: string, diameter: number, length: number, { on = 'floor_01', x = 0, z = 0 }: Placement = {}): this {
    this.put('cylinder', id, semantic_class, [diameter, length, diameter], { on, x, z });
    const { transform } = this.entities.at(-1)!;
    transform.position[1] = round(this.top(on) + diameter / 2);
    transform.rotation = [0, 0, 0.707107, 0.707107];
    return this;
  }

  hang(id: string, size: Vec3, x: number, z: number): this {
    this.put('cube', id, 'ceiling_lamp', size, { x, z });
    const entity = this.entities.at(-1)!;
    entity.transform.position[1] = round(CEILING_HEIGHT - size[1] / 2);
    entity.support = { type: 'attached', target_id: 'ceiling_01' };
    return this;
  }

  /** Oggetto fissato alla parete; `size[0]` è lo spessore. */
  mount(id: string, semantic_class: string, size: Vec3, y: number, z: number): this {
    this.put('cube', id, semantic_class, size, { z });
    const entity = this.entities.at(-1)!;
    entity.transform.position = [round(WALL_X + size[0] / 2), y, z];
    entity.support = { type: 'attached', target_id: 'wall_01' };
    return this;
  }

  /** Rampa inclinata attorno a Z e una cassa appoggiata sulla sua faccia. */
  ramp(degrees: number): this {
    const angle = (degrees * Math.PI) / 180;
    const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
    const rotation: Quaternion = [0, 0, round(Math.sin(angle / 2)), round(Math.cos(angle / 2))];
    const [length, thickness, crate] = [3, 0.1, 0.4];
    const center: Vec3 = [0, round((length / 2) * sin + (thickness / 2) * cos), 0];
    const offset = (thickness + crate) / 2;
    this.put('cube', 'ramp_01', 'ramp', [length, thickness, 1.5]);
    this.entities.at(-1)!.transform = { position: center, rotation, scale: [length, thickness, 1.5] };
    this.put('cube', 'crate_ramp', 'crate', [crate, crate, crate], { on: 'ramp_01' });
    this.entities.at(-1)!.transform = { position: [round(-offset * sin), round(center[1] + offset * cos), 0], rotation, scale: [crate, crate, crate] };
    return this;
  }

  done(index: number, subject: string, neighbour: string, elsewhere = neighbour): BaseScene {
    const material: Material = { id: 'mat_plain', base_color: [0.7, 0.7, 0.7], roughness: 0.8, metallic: 0 };
    const camera: Camera = { id: 'cam_main', position: [4, 2.5, 4], target: [0, 0.8, 0], fov_y_deg: 50, near: 0.1, far: 30 };
    return {
      subject, neighbour, elsewhere,
      scene: {
        schema_version: '0.1', scene_id: `synthetic_${String(index).padStart(2, '0')}`, seed: index,
        bounds: { min: [-4, -0.5, -4], max: [4, 6, 4] },
        environment: { ambient_color: [1, 1, 1], ambient_intensity: 0.4 },
        materials: [material], entities: this.entities,
        lights: [{ id: 'sun_01', type: 'directional', direction: [-0.4, -1, -0.3], color: [1, 1, 1], intensity: 2 }],
        cameras: [camera],
      },
    };
  }
}

const CHAIR: Vec3 = [0.45, 0.9, 0.45];
const CUP: Vec3 = [0.08, 0.1, 0.08];
const BOTTLE: Vec3 = [0.08, 0.3, 0.08];

/** Le prime dieci servono a calibrare le tolleranze. */
export function calibrationScenes(): BaseScene[] {
  return [
    new Builder().put('cube', 'chair_01', 'chair', CHAIR).put('cube', 'crate_01', 'crate', [0.5, 0.5, 0.5], { x: 1.5 }).done(1, 'chair_01', 'crate_01'),

    new Builder().put('cube', 'table_01', 'table', [1.6, 0.75, 0.9])
      .put('cube', 'chair_a', 'chair', CHAIR, { x: -0.4, z: 0.8 }).put('cube', 'chair_b', 'chair', CHAIR, { x: 0.4, z: 0.8, yaw: 10 })
      .put('cube', 'chair_c', 'chair', CHAIR, { x: -0.4, z: -0.8 }).put('cube', 'chair_d', 'chair', CHAIR, { x: 0.4, z: -0.8 })
      .put('cylinder', 'vase_01', 'vase', [0.15, 0.3, 0.15], { on: 'table_01' }).put('cylinder', 'cup_01', 'cup', CUP, { on: 'table_01', x: 0.5 })
      .done(2, 'vase_01', 'cup_01', 'chair_a'),

    new Builder().put('cube', 'shelf_01', 'bookshelf', [0.9, 1.8, 0.3])
      .put('cube', 'book_a', 'book', [0.2, 0.03, 0.15], { on: 'shelf_01', x: -0.2 }).put('cube', 'book_b', 'book', [0.18, 0.025, 0.14], { on: 'book_a', x: -0.2, yaw: 12 })
      .put('cube', 'book_c', 'book', [0.17, 0.04, 0.12], { on: 'shelf_01', x: 0.3 })
      .put('cube', 'book_d', 'book', [0.12, 0.03, 0.17], { on: 'shelf_01', x: 0.05 }).done(3, 'book_c', 'book_d', 'book_a'),

    new Builder().put('cube', 'rug_01', 'rug', [2.4, 0.01, 1.6]).put('cube', 'coffee_01', 'coffee_table', [1, 0.4, 0.6], { on: 'rug_01' })
      .put('cube', 'sofa_01', 'sofa', [2.2, 0.85, 0.9], { z: -1.6 }).put('cylinder', 'cup_01', 'cup', CUP, { on: 'coffee_01', x: 0.3 })
      .put('cube', 'book_01', 'book', [0.25, 0.03, 0.18], { on: 'coffee_01', x: -0.2 }).done(4, 'cup_01', 'book_01', 'sofa_01'),

    new Builder().ceiling().hang('lamp_01', [0.5, 0.4, 0.5], 0, 0).hang('lamp_02', [0.3, 0.9, 0.3], 1.5, 0)
      .put('cylinder', 'floorlamp_01', 'floor_lamp', [0.35, 1.7, 0.35], { x: -1.5 }).put('cube', 'crate_01', 'crate', [0.5, 0.5, 0.5], { x: -1.5, z: 1.5 })
      .done(5, 'floorlamp_01', 'crate_01', 'lamp_01'),

    new Builder().wall().mount('picture_01', 'picture', [0.03, 0.6, 0.9], 1.6, -1).mount('cabinet_01', 'cabinet', [0.35, 0.7, 1], 1.8, 1.2)
      .put('cube', 'stool_01', 'stool', [0.4, 0.45, 0.4], { x: 0 }).put('cube', 'stool_02', 'stool', [0.4, 0.45, 0.4], { x: 1 }).done(6, 'stool_01', 'stool_02', 'picture_01'),

    new Builder().put('sphere', 'ball_01', 'ball', [0.4, 0.4, 0.4], { x: -1 }).put('sphere', 'ball_02', 'ball', [0.22, 0.22, 0.22], { x: 0.3 })
      .put('capsule', 'vase_01', 'vase', [0.6, 0.6, 0.6], { x: 1.2 }).done(7, 'ball_01', 'ball_02'),

    new Builder().put('cube', 'crate_a', 'crate', [0.8, 0.8, 0.8]).put('cube', 'crate_b', 'crate', [0.7, 0.6, 0.7], { on: 'crate_a' })
      .put('cube', 'crate_c', 'crate', [0.6, 0.5, 0.6], { on: 'crate_b', yaw: 20 }).put('cube', 'crate_d', 'crate', [0.25, 0.3, 0.25], { on: 'crate_c', x: -0.13 })
      .put('cube', 'crate_e', 'crate', [0.2, 0.2, 0.2], { on: 'crate_c', x: 0.15 }).done(8, 'crate_d', 'crate_e', 'crate_a'),

    new Builder().put('cube', 'table_01', 'table', [1.4, 0.75, 0.8], { yaw: 33 }).put('cube', 'chair_01', 'chair', CHAIR, { x: 1.5, yaw: -57 })
      .put('cube', 'chair_02', 'chair', CHAIR, { x: -1.5, yaw: 121 }).put('cube', 'monitor_01', 'monitor', [0.6, 0.4, 0.08], { on: 'table_01', yaw: 33 }).done(9, 'chair_01', 'chair_02'),

    new Builder().put('cube', 'table_01', 'table', [1.5, 0.75, 0.8]).lay('bottle_01', 'bottle', 0.08, 0.3, { on: 'table_01', x: -0.3 })
      .put('cylinder', 'bottle_02', 'bottle', BOTTLE, { on: 'table_01', x: 0.4 }).lay('bottle_03', 'bottle', 0.1, 0.35, { x: 2 }).done(10, 'bottle_02', 'bottle_01', 'bottle_03'),
  ];
}

/** Le altre dieci non si guardano finché le tolleranze non sono fissate. */
export function verificationScenes(): BaseScene[] {
  const bar = new Builder().put('cube', 'bar_01', 'table', [2.4, 1.05, 0.6]);
  for (let i = 0; i < 4; i++) bar.put('cylinder', `stool_${i}`, 'stool', [0.35, 0.75, 0.35], { x: round(-0.9 + i * 0.6), z: 0.7 });
  for (let i = 0; i < 5; i++) bar.put('cylinder', `bottle_${i}`, 'bottle', BOTTLE, { on: 'bar_01', x: round(-1 + i * 0.12), z: -0.15 });
  bar.put('cylinder', 'cup_01', 'cup', CUP, { on: 'bar_01', x: 0.6 }).put('cylinder', 'cup_02', 'cup', CUP, { on: 'bar_01', x: 0.8 });

  // Casse accostate senza spazio: si toccano ma non si compenetrano.
  const warehouse = new Builder();
  for (let i = 0; i < 9; i++) warehouse.put('cube', `crate_${i}`, 'crate', [0.6, 0.6, 0.6], { x: round((i % 3) * 0.6 - 2), z: round(Math.floor(i / 3) * 0.6 - 1) });
  warehouse.put('cube', 'crate_top', 'crate', [0.6, 0.5, 0.6], { on: 'crate_4', x: -1.4, z: -0.4 }).put('cube', 'crate_x', 'crate', [0.5, 0.5, 0.5], { x: 1.5 }).put('cube', 'crate_y', 'crate', [0.5, 0.5, 0.5], { x: 2.3 });

  const banquet = new Builder().put('cube', 'table_01', 'table', [2.4, 0.78, 1]);
  for (let i = 0; i < 20; i++) banquet.put('cylinder', `cup_${i}`, 'cup', CUP, { on: 'table_01', x: round(-1 + (i % 10) * 0.2), z: i < 10 ? -0.3 : 0.3 });
  banquet.put('sphere', 'ball_01', 'ball', [0.12, 0.12, 0.12], { on: 'table_01' }).put('cube', 'book_01', 'book', [0.2, 0.04, 0.15], { on: 'table_01', x: 0.5 });

  const crowded = new Builder().ceiling().wall();
  for (let i = 0; i < 24; i++) crowded.put(i % 2 ? 'cube' : 'cylinder', `crate_${i}`, 'crate', [0.3, round(0.2 + (i % 5) * 0.1), 0.3], { x: round(-2 + (i % 6) * 0.8), z: round(-2 + Math.floor(i / 6) * 1.1), yaw: i * 13 });
  for (let i = 0; i < 4; i++) crowded.hang(`lamp_${i}`, [0.3, 0.3, 0.3], round(-1.5 + i), 0);
  for (let i = 0; i < 4; i++) crowded.mount(`picture_${i}`, 'picture', [0.02, 0.4, 0.6], 1.7, round(-2 + i * 1.2));

  return [
    new Builder().ceiling().put('cube', 'bed_01', 'bed', [1.6, 0.55, 2], { x: -1 }).put('cube', 'cabinet_01', 'cabinet', [0.45, 0.5, 0.4], { x: 0.3, z: -0.7 })
      .put('cylinder', 'vase_01', 'vase', [0.12, 0.25, 0.12], { on: 'cabinet_01', x: 0.3, z: -0.7 }).hang('lamp_01', [0.6, 0.25, 0.6], -1, 0)
      .put('cube', 'stool_01', 'stool', [0.4, 0.45, 0.4], { x: 1.5 }).put('cube', 'stool_02', 'stool', [0.4, 0.45, 0.4], { x: 1.5, z: 1.2, yaw: 45 }).done(11, 'stool_01', 'stool_02', 'lamp_01'),

    new Builder().wall().put('cube', 'desk_01', 'table', [0.7, 0.74, 1.6], { x: -2.6 }).put('cube', 'monitor_01', 'monitor', [0.06, 0.4, 0.7], { on: 'desk_01', x: -2.8 })
      .mount('monitor_02', 'monitor', [0.05, 0.5, 0.9], 1.7, 0).put('cube', 'chair_01', 'chair', [0.55, 1.05, 0.55], { x: -1.7, yaw: 80 })
      .put('cube', 'book_01', 'book', [0.2, 0.02, 0.28], { on: 'desk_01', x: -2.45, z: 0.5 }).put('cylinder', 'cup_01', 'cup', CUP, { on: 'desk_01', x: -2.45, z: -0.5 }).done(12, 'cup_01', 'book_01', 'chair_01'),

    new Builder().ramp(15).put('cube', 'crate_01', 'crate', [0.5, 0.5, 0.5], { x: 0, z: 1.6 }).put('cube', 'crate_02', 'crate', [0.4, 0.6, 0.4], { x: 1, z: 1.6 }).done(13, 'crate_01', 'crate_02', 'ramp_01'),

    bar.done(14, 'cup_01', 'cup_02', 'stool_0'),
    warehouse.done(15, 'crate_x', 'crate_y', 'crate_0'),

    new Builder().put('cylinder', 'column_01', 'column', [0.4, 2.8, 0.4], { x: -1.5 }).put('cylinder', 'column_02', 'column', [0.4, 2.8, 0.4], { x: 1.5 })
      .put('sphere', 'ball_01', 'ball', [0.3, 0.3, 0.3], { z: 1.8 }).put('sphere', 'ball_02', 'ball', [0.5, 0.5, 0.5], { z: 0.3 })
      .put('sphere', 'ball_top', 'ball', [0.2, 0.2, 0.2], { on: 'column_01', x: -1.5 }).done(16, 'ball_01', 'ball_02', 'column_02'),

    new Builder().wall().mount('picture_01', 'picture', [0.04, 1, 0.7], 1.6, -1.8).mount('picture_02', 'picture', [0.04, 0.5, 0.5], 1.6, 0).mount('picture_03', 'picture', [0.04, 1.2, 1.5], 1.6, 1.7)
      .put('cylinder', 'column_01', 'column', [0.35, 1.1, 0.35], { x: 0 }).put('capsule', 'vase_01', 'vase', [0.5, 0.5, 0.5], { on: 'column_01' })
      .put('cube', 'stool_01', 'stool', [0.5, 0.45, 0.4], { x: 1.5 }).put('cube', 'stool_02', 'stool', [0.5, 0.45, 0.4], { x: 1.5, z: 1 }).done(17, 'stool_02', 'stool_01', 'picture_01'),

    banquet.done(18, 'book_01', 'ball_01', 'cup_0'),

    new Builder().wall().put('cube', 'base_01', 'cabinet', [0.6, 0.9, 1.2], { x: -2.7, z: -0.6 }).put('cube', 'base_02', 'cabinet', [0.6, 0.9, 1.2], { x: -2.7, z: 0.6 })
      .mount('upper_01', 'cabinet', [0.35, 0.7, 1.2], 1.85, -0.6).mount('upper_02', 'cabinet', [0.35, 0.7, 1.2], 1.85, 0.6)
      .put('cylinder', 'bottle_01', 'bottle', BOTTLE, { on: 'base_01', x: -2.5, z: -0.8 }).put('cylinder', 'bottle_02', 'bottle', BOTTLE, { on: 'base_01', x: -2.5, z: -0.3 })
      .put('cube', 'stool_01', 'stool', [0.4, 0.6, 0.4], { x: -1 }).done(19, 'bottle_01', 'bottle_02', 'stool_01'),

    crowded.done(20, 'crate_7', 'crate_9', 'lamp_0'),
  ];
}
