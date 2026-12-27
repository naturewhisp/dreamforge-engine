import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { cameraFrame } from '../src/camera.ts';
import { stateHash } from '../src/canonical.ts';
import { gameCamera } from '../src/game/camera.ts';
import { boundingBox } from '../src/geometry.ts';
import { decodePng } from '../src/render/png.ts';
import { SnapshotRenderer } from '../src/render/renderer.ts';
import { levelViews, SNAPSHOT_SIZE, standardViews } from '../src/render/views.ts';
import { validateContract } from '../src/schema.ts';
import type { Camera, Entity, Quaternion, Scene, Vec3 } from '../src/types.ts';
import { rayHit, visibleFraction } from '../src/visibility.ts';
import { box, floatingChair, room } from './helpers.ts';

const folder = mkdtempSync(join(tmpdir(), 'snapshot-'));
const renderer = new SnapshotRenderer();
before(async () => { await renderer.open(); });
after(async () => { await renderer.close(); rmSync(folder, { recursive: true, force: true }); });

const take = async (scene: Scene, name: string, cameras: Camera[] = standardViews(scene), by = renderer) => {
  const directory = join(folder, name);
  const snapshot = await by.snapshot({ scene, cameras, directory, snapshotId: `snap_${name}` });
  const image = (view: number, pass: 'rgb' | 'depth' | 'entity_id') => decodePng(readFileSync(join(directory, snapshot.views[view]!.files[pass])));
  return { snapshot, image, directory };
};

/** Un po' di tutto, ruotato in ogni modo, con muri visti da dietro e oggetti che si coprono. */
function clutter(seed: number): Scene {
  let state = seed;
  const between = (low: number, high: number) => low + ((high - low) * (state = (Math.imul(state, 1664525) + 1013904223) >>> 0)) / 2 ** 32;
  const scene = floatingChair();
  scene.entities = [scene.entities.find(({ id }) => id === 'floor_01')!];
  for (let index = 0; index < 14; index++) {
    const primitive = (['cube', 'sphere', 'cylinder', 'capsule', 'plane'] as const)[index % 5]!;
    const parts = [between(-1, 1), between(-1, 1), between(-1, 1), between(-1, 1)];
    const length = Math.hypot(...parts);
    const [w, h, d] = [between(0.4, 1.6), between(0.4, 1.6), between(0.4, 1.6)];
    const scale: Vec3 = primitive === 'cube' ? [w, h, d] : primitive === 'cylinder' ? [w, h, w] : primitive === 'plane' ? [w, 1, d] : [w, w, w];
    scene.entities.push({
      ...box(`thing_${index}`, [1, 1, 1], [0, 0, 0], { support: { type: 'none' } }), mesh: { primitive },
      transform: { position: [between(-2.2, 2.2), between(0.6, 3), between(-2.2, 2.2)], rotation: parts.map((part) => part / length) as Quaternion, scale },
    });
  }
  return scene;
}

test('tre viste, tre passate, formati del contratto', async () => {
  const scene = floatingChair();
  const { snapshot, image } = await take(scene, 'formats');
  assert.deepEqual(validateContract('snapshot', snapshot), []);
  assert.deepEqual(snapshot.views.map(({ camera_id }) => camera_id), ['cam_main', 'std_top', 'std_corner']);
  assert.equal(snapshot.state_hash, stateHash(scene));
  assert.deepEqual(snapshot.views[0]!.entity_colors, { chair_01: 1, floor_01: 2 }, 'numeri in ordine di ID');
  for (const view of snapshot.views.keys()) {
    const [rgb, depth, ids] = [image(view, 'rgb'), image(view, 'depth'), image(view, 'entity_id')];
    for (const png of [rgb, depth, ids]) assert.deepEqual([png.width, png.height], [SNAPSHOT_SIZE, SNAPSHOT_SIZE]);
    assert.deepEqual([[rgb.colorType, rgb.bitDepth], [depth.colorType, depth.bitDepth], [ids.colorType, ids.bitDepth]], [[2, 8], [0, 16], [3, 8]]);
    assert.ok(new Set(rgb.data).size > 10, 'l’immagine a colori non è vuota');
  }
});

test('ogni pixel di oggetti e profondità coincide con i raggi calcolati sulla CPU', async () => {
  let [checked, wrongId, worstDepth] = [0, 0, 0];
  for (const seed of [1, 2, 3]) {
    const scene = clutter(seed);
    const cameras = standardViews(scene);
    const { snapshot, image } = await take(scene, `clutter_${seed}`);
    cameras.forEach((camera, view) => {
      const [ids, depth] = [image(view, 'entity_id'), image(view, 'depth')];
      const colors = snapshot.views[view]!.entity_colors;
      const { right, up, forward, slope } = cameraFrame(camera);
      for (let row = 3; row < SNAPSHOT_SIZE; row += 8) for (let column = 5; column < SNAPSHOT_SIZE; column += 8) {
        const [x, y] = [((column + 0.5) / SNAPSHOT_SIZE * 2 - 1) * slope, (1 - (row + 0.5) / SNAPSHOT_SIZE * 2) * slope];
        const ray = forward.map((part, axis) => part + right[axis]! * x + up[axis]! * y) as Vec3;
        const length = Math.hypot(...ray);
        const direction = ray.map((part) => part / length) as Vec3;
        let [best, id] = [Infinity, 0];
        for (const entity of scene.entities) {
          const at = rayHit(entity, camera.position, direction);
          if (at !== null && at / length >= camera.near && at / length <= camera.far && at < best) [best, id] = [at, colors[entity.id]!];
        }
        const offset = row * SNAPSHOT_SIZE + column;
        checked++;
        if (ids.data[offset] !== id) { wrongId++; continue; }
        if (id === 0) assert.equal(depth.data[offset], 65535, 'dove non c’è nulla la profondità è massima');
        else worstDepth = Math.max(worstDepth, Math.abs(camera.near + (depth.data[offset]! / 65535) * (camera.far - camera.near) - best / length));
      }
    });
  }
  // Sui bordi e sulle sagome curve, fatte di facce piane, i due metodi possono differire di un pixel.
  assert.ok(wrongId / checked < 0.005, `${wrongId} pixel diversi su ${checked}`);
  assert.ok(worstDepth < 0.03, `profondità: errore massimo ${worstDepth} m`);
});

test('la quota visibile calcolata sulla CPU è quella che si conta nelle immagini', async () => {
  const scene = clutter(4);
  const camera = standardViews(scene).at(-1)!;
  const pixels = async (entities: Entity[], id: string, name: string) => {
    const { snapshot, image } = await take({ ...scene, entities }, name, [camera]);
    return image(0, 'entity_id').data.filter((value) => value === snapshot.views[0]!.entity_colors[id]).length;
  };
  for (const [index, entity] of scene.entities.slice(1).entries()) {
    const alone = await pixels([{ ...entity, support: { type: 'none' } }], entity.id, `alone_${index}`);
    if (alone < 400) continue;
    const seen = await pixels(scene.entities, entity.id, `seen_${index}`);
    const fraction = visibleFraction(scene.entities, entity.id, camera);
    assert.ok(Math.abs(fraction - seen / alone) < 0.06, `${entity.id}: raggi ${fraction}, immagini ${seen / alone}`);
  }
});

test('la stessa scena dà gli stessi file, byte per byte', async () => {
  const scene = clutter(5);
  const [first, second] = [await take(scene, 'same_a'), await take(scene, 'same_b')];
  for (const { files } of first.snapshot.views) for (const file of Object.values(files)) {
    assert.ok(readFileSync(join(first.directory, file)).equals(readFileSync(join(second.directory, file))), file);
  }
});

test('un muro non copre la stanza se lo si guarda da fuori', async () => {
  const wall: Entity = { ...box('wall_01', [1, 1, 1], [0, 0, 0], { support: { type: 'none' } }), mesh: { primitive: 'plane' }, transform: { position: [0, 1.5, 3], rotation: [-Math.SQRT1_2, 0, 0, Math.SQRT1_2], scale: [6, 1, 3] } };
  const scene = room(box('crate_01', [1, 1, 1], [0, 0, 0]), wall);
  const outside: Camera = { id: 'cam_main', position: [0, 1.5, 8], target: [0, 0.5, 0], fov_y_deg: 50, near: 0.1, far: 30 };
  const { snapshot, image } = await take(scene, 'wall', [outside, { ...outside, id: 'cam_back', position: [0, 1.5, -8] }]);
  const count = (view: number, id: string) => image(view, 'entity_id').data.filter((value) => value === snapshot.views[view]!.entity_colors[id]).length;
  assert.equal(count(0, 'wall_01'), 0);
  assert.ok(count(0, 'crate_01') > 1000);
  assert.ok(count(1, 'wall_01') > 1000, 'da dentro il muro si vede');
});

/** Colore medio dei pixel di un oggetto. */
const average = ({ data }: { data: ArrayLike<number> }, ids: ArrayLike<number>, wanted: number): Vec3 => {
  const [sum, pixels]: [Vec3, number[]] = [[0, 0, 0], Array.from(ids).flatMap((id, at) => (id === wanted ? [at] : []))];
  for (const at of pixels) for (const channel of [0, 1, 2]) sum[channel]! += data[at * 3 + channel]! / pixels.length;
  return sum;
};

test('i colori sono quelli dei materiali, le luci illuminano e gli oggetti fanno ombra', async () => {
  const scene = room({ ...box('red_01', [1, 1, 1], [0, 0, 0]), material_id: 'mat_red' });
  scene.materials.push({ id: 'mat_red', base_color: [0.8, 0.02, 0.02], roughness: 0.9, metallic: 0 });
  scene.lights = [{ id: 'sun_01', type: 'directional', direction: [-1, -1, 0], color: [1, 1, 1], intensity: 3 }];
  const views = standardViews(scene).slice(1, 2);
  const { snapshot, image } = await take(scene, 'colors', views);
  const [ids, colors] = [image(0, 'entity_id').data, snapshot.views[0]!.entity_colors];
  const red = average(image(0, 'rgb'), ids, colors['red_01']!);
  assert.ok(red[0] > 150 && red[1] < 60 && red[2] < 60, `il cubo rosso risulta ${red}`);

  // Il sole viene da +X, quindi l'ombra cade sul pavimento verso -X, che dall'alto è a sinistra.
  const floor = (x: number) => {
    const { position, near: _ } = views[0]!;
    const { slope } = cameraFrame(views[0]!);
    const column = Math.round(((x / (position[1] * slope)) * 0.5 + 0.5) * SNAPSHOT_SIZE);
    const at = (SNAPSHOT_SIZE / 2) * SNAPSHOT_SIZE + column;
    assert.equal(ids[at], colors['floor_01'], 'il punto è sul pavimento');
    return image(0, 'rgb').data[at * 3]!;
  };
  assert.ok(floor(-1) < floor(1) * 0.8, `ombra ${floor(-1)}, luce ${floor(1)}`);

  const lamp = await take({ ...scene, lights: [{ id: 'lamp_01', type: 'point', position: [0, 3, 0], color: [0, 0, 1], intensity: 40 }] }, 'lamp', views);
  const blue = average(lamp.image(0, 'rgb'), ids, colors['floor_01']!);
  assert.ok(blue[2] > blue[0] + 20, `con una lampada blu il pavimento risulta ${blue}`);
});

test('le viste generate contengono tutto ciò che c’è, anche se i confini della scena sono enormi', () => {
  for (const seed of [1, 2, 3, 4]) {
    const scene = clutter(seed);
    scene.bounds = { min: [-250, -50, -250], max: [250, 100, 250] };
    for (const camera of standardViews(scene).slice(1)) {
      const { right, up, forward, slope } = cameraFrame(camera);
      const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
      let widest = 0;
      for (const { min, max } of scene.entities.map(boundingBox)) for (let corner = 0; corner < 8; corner++) {
        const point = [0, 1, 2].map((axis) => ((corner >> axis) & 1 ? max : min)[axis]! - camera.position[axis]!) as Vec3;
        const depth = dot(point, forward);
        assert.ok(depth > camera.near && depth < camera.far, `${camera.id}: distanza ${depth}`);
        widest = Math.max(widest, Math.abs(dot(point, right)) / (depth * slope), Math.abs(dot(point, up)) / (depth * slope));
      }
      assert.ok(widest <= 1 && widest > 0.6, `${camera.id}: occupa ${widest} dell'immagine`);
    }
  }
});

test('in un livello si aggiungono gli occhi di chi gioca, dal primo all’ultimo passaggio', () => {
  const scene = floatingChair();
  const edges = Array.from({ length: 9 }, (_, index) => ({ start: [index * 5, 0, 0] as Vec3, heading: [1, 0] as [number, number] }));
  const views = levelViews(scene, edges).slice(3);
  assert.deepEqual(views.map(({ id }) => id), ['std_play_1', 'std_play_2', 'std_play_3', 'std_play_4']);
  assert.deepEqual([views[0]!.position, views[3]!.position], [gameCamera('x', edges[0]!.start, [1, 0]).position, gameCamera('x', edges[8]!.start, [1, 0]).position]);
  assert.equal(levelViews(scene, edges.slice(0, 1)).length, 4);
  assert.equal(levelViews(scene, []).length, 3);
});

test('un browser che non risponde non blocca lo studio', async () => {
  const slow = new SnapshotRenderer({ timeoutMs: 1 });
  try {
    await assert.rejects(take(clutter(7), 'slow', undefined, slow), /non risponde/);
  } finally {
    await slow.close();
  }
});

test('ogni tanto il browser si riavvia da solo, senza cambiare le immagini', async () => {
  const tidy = new SnapshotRenderer({ restartEvery: 1 });
  try {
    const [first, second] = [await take(clutter(8), 'tidy_a', undefined, tidy), await take(clutter(8), 'tidy_b', undefined, tidy)];
    assert.equal(tidy.starts, 2);
    assert.deepEqual(first.image(1, 'rgb').data, second.image(1, 'rgb').data);
  } finally {
    await tidy.close();
  }
});

test('se il browser cade, il renderer lo riavvia e consegna lo stesso snapshot', async () => {
  const scene = clutter(6);
  const first = await take(scene, 'crash_a');
  await renderer.kill();
  const second = await take(scene, 'crash_b');
  assert.deepEqual(first.image(0, 'entity_id').data, second.image(0, 'entity_id').data);
});

test('più di 255 oggetti non si possono colorare: errore chiaro invece di immagini sbagliate', async () => {
  const many = room(...Array.from({ length: 255 }, (_, index) => box(`crate_${index}`, [0.1, 0.1, 0.1], [0, 0, 0])));
  await assert.rejects(take(many, 'many'), /255/);
});
