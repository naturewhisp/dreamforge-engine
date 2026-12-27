/** La parte degli snapshot che gira nel browser. Disegna la scena com'è scritta, senza abbellimenti. */
import * as THREE from 'three';
import type { PageRequest, PageResult } from '../src/render/renderer.ts';
import type { Entity, Light, Scene } from '../src/types.ts';

type Solid = THREE.Mesh<THREE.BufferGeometry, THREE.Material>;

const BACKGROUND = 0xb9c4d0;
const SHADOW_SIZE = 2048;

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
// Le ombre non dipendono dalla camera: si calcolano una volta per snapshot e non per ogni immagine.
renderer.shadowMap.autoUpdate = false;
const floats = new THREE.WebGLRenderTarget(1, 1, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });

/** Un materiale di misura per ogni numero di oggetto. Restano in memoria: così lo shader si compila una volta sola. */
const measures = new Map<number, THREE.ShaderMaterial>();

/** ID nel rosso e profondità lineare nel verde, da `near` a `far`. */
function measure(id: number, near: number, far: number): THREE.ShaderMaterial {
  const material = measures.get(id) ?? measuring();
  measures.set(id, material);
  Object.assign(material.uniforms, { id: { value: id }, near: { value: near }, far: { value: far } });
  material.uniformsNeedUpdate = true;
  return material;
}

const measuring = () => new THREE.ShaderMaterial({
  uniforms: { id: { value: 0 }, near: { value: 0 }, far: { value: 1 } },
  vertexShader: 'varying float depth; void main(){ vec4 view = modelViewMatrix * vec4(position, 1.0); depth = -view.z; gl_Position = projectionMatrix * view; }',
  fragmentShader: 'uniform float id, near, far; varying float depth; void main(){ gl_FragColor = vec4(id, (depth - near) / (far - near), 0.0, 1.0); }',
});

function geometry({ mesh }: Entity): THREE.BufferGeometry {
  switch (mesh.primitive) {
    case 'cube': return new THREE.BoxGeometry(1, 1, 1);
    case 'sphere': return new THREE.SphereGeometry(0.5, 96, 48);
    case 'cylinder': return new THREE.CylinderGeometry(0.5, 0.5, 1, 96);
    case 'capsule': return new THREE.CapsuleGeometry(0.25, 0.5, 24, 96);
    // Una faccia sola, verso +Y: da dietro non si vede.
    case 'plane': return new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  }
}

function light(source: Light, center: THREE.Vector3, radius: number): THREE.Object3D[] {
  const color = new THREE.Color(...source.color);
  if (source.type === 'point') {
    const lamp = new THREE.PointLight(color, source.intensity);
    lamp.position.set(...source.position);
    return [lamp];
  }
  const sun = new THREE.DirectionalLight(color, source.intensity);
  sun.target.position.copy(center);
  sun.position.copy(center).addScaledVector(new THREE.Vector3(...source.direction).normalize(), -radius * 2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(SHADOW_SIZE, SHADOW_SIZE);
  Object.assign(sun.shadow.camera, { left: -radius, right: radius, top: radius, bottom: -radius, near: radius * 0.5, far: radius * 3.5 });
  sun.shadow.normalBias = (radius / SHADOW_SIZE) * 3;
  return [sun, sun.target];
}

function assemble(scene: Scene): { world: THREE.Scene; meshes: Map<string, Solid> } {
  const world = new THREE.Scene();
  world.background = new THREE.Color(BACKGROUND);
  const materials = new Map(scene.materials.map(({ id, base_color, roughness, metallic }) => [id, new THREE.MeshStandardMaterial({ color: new THREE.Color(...base_color), roughness, metalness: metallic })]));
  const meshes = new Map(scene.entities.map((entity) => {
    const mesh: Solid = new THREE.Mesh(geometry(entity), materials.get(entity.material_id)!);
    const { position, rotation, scale } = entity.transform;
    mesh.position.set(...position);
    mesh.quaternion.set(...rotation);
    mesh.scale.set(...scale);
    mesh.castShadow = mesh.receiveShadow = true;
    world.add(mesh);
    return [entity.id, mesh] as const;
  }));
  world.updateMatrixWorld(true);
  const sphere = new THREE.Box3().setFromObject(world).getBoundingSphere(new THREE.Sphere());
  world.add(new THREE.AmbientLight(new THREE.Color(...scene.environment.ambient_color), scene.environment.ambient_intensity));
  for (const source of scene.lights) world.add(...light(source, sphere.center, Math.max(sphere.radius, 0.5)));
  return { world, meshes };
}

function encode(data: Uint8Array): string {
  let text = '';
  for (let at = 0; at < data.length; at += 0x8000) text += String.fromCharCode(...data.subarray(at, at + 0x8000));
  return btoa(text);
}

let previous: THREE.Scene | null = null;

function release(world: THREE.Scene | null): void {
  world?.traverse((part) => {
    if (part instanceof THREE.Mesh) {
      (part.geometry as THREE.BufferGeometry).dispose();
      (part.material as THREE.Material).dispose();
    }
    if (part instanceof THREE.DirectionalLight) part.dispose();
  });
}

function drawSnapshot({ scene, views, colors, size }: PageRequest): PageResult {
  renderer.setPixelRatio(1);
  renderer.setSize(size, size, false);
  floats.setSize(size, size);
  const { world, meshes } = assemble(scene);
  renderer.shadowMap.needsUpdate = true;
  const gl = renderer.getContext() as WebGL2RenderingContext;
  const drawn = views.map(({ camera: { position, fov_y_deg, near, far }, frame: { right, up, forward } }) => {
    const camera = new THREE.PerspectiveCamera(fov_y_deg, 1, near, far);
    // La stessa terna di assi dei raggi sulla CPU, invece di lasciarla ricavare a Three.js.
    camera.matrixAutoUpdate = false;
    camera.matrix.set(right[0], up[0], -forward[0], position[0], right[1], up[1], -forward[1], position[1], right[2], up[2], -forward[2], position[2], 0, 0, 0, 1);
    camera.updateMatrixWorld(true);

    renderer.setRenderTarget(null);
    renderer.render(world, camera);
    const color = new Uint8Array(size * size * 4);
    gl.readPixels(0, 0, size, size, gl.RGBA, gl.UNSIGNED_BYTE, color);

    const original = new Map([...meshes].map(([id, mesh]) => [id, mesh.material] as const));
    const background = world.background;
    world.background = null;
    for (const [id, mesh] of meshes) mesh.material = measure(colors[id]!, near, far);
    renderer.setRenderTarget(floats);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    renderer.render(world, camera);
    const measured = new Float32Array(size * size * 4);
    renderer.readRenderTargetPixels(floats, 0, 0, size, size, measured);
    for (const [id, mesh] of meshes) mesh.material = original.get(id)!;
    world.background = background;

    const [rgb, ids, depth] = [new Uint8Array(size * size * 3), new Uint8Array(size * size), new Uint8Array(size * size * 2)];
    for (let row = 0; row < size; row++) for (let column = 0; column < size; column++) {
      // WebGL conta le righe dal basso.
      const [to, from] = [row * size + column, ((size - 1 - row) * size + column) * 4];
      rgb.set(color.subarray(from, from + 3), to * 3);
      ids[to] = Math.round(measured[from]!);
      const level = ids[to] === 0 ? 65535 : Math.round(Math.max(0, Math.min(1, measured[from + 1]!)) * 65535);
      depth[to * 2] = level >> 8;
      depth[to * 2 + 1] = level & 255;
    }
    return { rgb: encode(rgb), ids: encode(ids), depth: encode(depth) };
  });
  // La scena precedente si libera solo ora, quando la nuova ne ha già riusato gli shader.
  release(previous);
  previous = world;
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  return { adapter: String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)), views: drawn };
}

Object.assign(globalThis, { drawSnapshot });
