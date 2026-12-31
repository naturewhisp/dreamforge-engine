/** Aspetto del livello. Disegna ciò che la simulazione decide: non contiene regole di gioco. */
import * as THREE from 'three';
import { PLAYER, type GameSimulation, type GameState } from '../src/game/simulation.ts';
import type { Level } from '../src/game/types.ts';
import type { Entity } from '../src/types.ts';

const HAZE = 0xf2a283;
/** Lanterne di carta che si alzano quando si arriva al traguardo. */
const SKY_LANTERNS = 90;
const FACADE_HEIGHT = 34;
const PALETTE = { roof: 0xd9643f, roofLight: 0xf08a5a, ledge: 0x2f8f8b, mover: 0xffc247, hazard: 0x5b1236, coin: 0xffc93c, cream: 0xfff3e2, coat: 0xd9365e, ink: 0x3b1530 };
const FACADES = [0x8a3f5c, 0x7b4570, 0x9c4a55, 0x6d3f6e];

/** Numeri ripetibili, così la città è sempre la stessa. */
function scatter(seed: number): () => number {
  let state = seed;
  return () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 2 ** 32;
}

function paint(width: number, height: number, draw: (context: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [width, height];
  draw(canvas.getContext('2d')!);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

/** Finestre: la versione `lit` contiene solo quelle accese, su fondo nero, e fa da luce propria. */
const windows = (lit: boolean) => paint(256, 256, (context) => {
  const random = scatter(5);
  context.fillStyle = lit ? '#000' : '#fff';
  context.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 4; x++) for (let y = 0; y < 4; y++) {
    const on = random() < 0.4;
    if (lit && !on) continue;
    context.fillStyle = lit ? '#ffc46b' : '#4d2a52';
    context.beginPath();
    context.roundRect(16 + x * 64, 14 + y * 64, 32, 42, [16, 16, 3, 3]);
    context.fill();
  }
});

const tiles = () => paint(64, 64, (context) => {
  context.fillStyle = '#fff';
  context.fillRect(0, 0, 64, 64);
  context.strokeStyle = '#c9a79b';
  context.lineWidth = 3;
  for (let row = 0; row < 2; row++) for (let column = -1; column < 3; column++) {
    context.beginPath();
    context.arc(column * 32 + (row ? 16 : 0) + 16, row * 32, 16, 0, Math.PI);
    context.stroke();
  }
});

/** L'inclinazione con cui sono state giocate tutte le partite fino al 31 dicembre 2026: 27 gradi. */
export const TILT = 0.475;

export class View {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(60, 1, 0.1, 400);
  private readonly sun = new THREE.DirectionalLight(0xffc48a, 3.4);
  private readonly sky: THREE.Mesh;
  private readonly player = new THREE.Group();
  private readonly body = new THREE.Group();
  private readonly scarf: THREE.Mesh[] = [];
  private readonly blob: THREE.Mesh;
  private readonly puffs: { mesh: THREE.Mesh; velocity: THREE.Vector3; life: number }[] = [];
  private readonly textures = { windows: windows(false), lit: windows(true), tiles: tiles() };
  private world = new THREE.Group();
  private tops: { id: string; x: number; z: number; w: number; d: number; y: number }[] = [];
  private readonly movers = new Map<string, THREE.Object3D>();
  private readonly coins = new Map<string, THREE.Object3D>();
  private lantern: THREE.Object3D | null = null;
  private readonly skyLanterns: THREE.InstancedMesh;
  /** Secondi dall'inizio della festa, o `null` se si sta giocando. */
  private party: number | null = null;
  private facing = 0;
  private squash = 1;
  private readonly focus = new THREE.Vector3();
  yaw = 0;
  /** Quanto la telecamera guarda dall'alto quando nessuno la muove, in radianti sopra l'orizzonte. */
  tilt = TILT;
  private pitch = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.scene.fog = new THREE.Fog(HAZE, 30, 150);

    this.sky = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 20), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: 'varying vec3 v; void main(){ v = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec3 v; void main(){
        vec3 d = normalize(v); float h = d.y;
        vec3 c = mix(vec3(1.0,.80,.56), vec3(.96,.50,.42), smoothstep(-.02,.22,h));
        c = mix(c, vec3(.42,.28,.55), smoothstep(.18,.75,h));
        float s = dot(d, normalize(vec3(.62,.2,.36)));
        c += vec3(1.0,.62,.30) * pow(max(s,0.0), 24.0) * .45;
        c = mix(c, vec3(1.0,.95,.80), smoothstep(.9955,.9968,s));
        gl_FragColor = vec4(c, 1.0); }`,
    }));
    this.scene.add(this.sky, new THREE.HemisphereLight(0xffd9b8, 0x8a5a86, 1.9));
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    Object.assign(this.sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 1, far: 80 });
    this.sun.shadow.bias = -0.0008;
    this.scene.add(this.sun, this.sun.target, this.world);

    this.buildPlayer();
    this.blob = new THREE.Mesh(new THREE.CircleGeometry(PLAYER.radius * 1.15, 24), new THREE.MeshBasicMaterial({ color: PALETTE.ink, transparent: true, opacity: 0.45, depthWrite: false }));
    this.blob.rotation.x = -Math.PI / 2;
    this.scene.add(this.player, this.blob);
    for (let index = 0; index < 28; index++) {
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), new THREE.MeshBasicMaterial({ color: PALETTE.cream }));
      mesh.visible = false;
      this.puffs.push({ mesh, velocity: new THREE.Vector3(), life: 0 });
      this.scene.add(mesh);
    }
    // Un lume chiaro in basso e carta più scura in alto, senza luci vere: sono troppe.
    const paper = new THREE.CylinderGeometry(0.34, 0.24, 0.62, 10);
    const glow = Float32Array.from({ length: paper.attributes['position']!.count }, (_, index) => (paper.attributes['position']!.getY(index) > 0 ? 0 : 1));
    paper.setAttribute('color', new THREE.BufferAttribute(Float32Array.from([...glow].flatMap((low) => [1, low ? 0.86 : 0.42, low ? 0.5 : 0.16])), 3));
    this.skyLanterns = new THREE.InstancedMesh(paper, new THREE.MeshBasicMaterial({ vertexColors: true }), SKY_LANTERNS);
    this.skyLanterns.frustumCulled = false;
    this.skyLanterns.visible = false;
    this.scene.add(this.skyLanterns);
    const resize = () => {
      this.renderer.setSize(innerWidth, innerHeight, false);
      this.camera.aspect = innerWidth / innerHeight;
      // In verticale serve più campo, altrimenti ai lati non si vede dove saltare.
      this.camera.fov = this.camera.aspect < 1 ? 74 : 58;
      this.camera.updateProjectionMatrix();
    };
    addEventListener('resize', resize);
    resize();
  }

  private buildPlayer(): void {
    const material = (color: number) => new THREE.MeshStandardMaterial({ color, roughness: 0.7 });
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.33, 24, 18), material(PALETTE.cream));
    head.position.y = 1.12;
    const coat = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.37, 0.85, 20), material(PALETTE.coat));
    coat.position.y = 0.5;
    const hat = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.42, 20), material(PALETTE.ink));
    hat.position.set(-0.04, 1.5, 0);
    hat.rotation.z = 0.18;
    this.body.add(head, coat, hat);
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 8), new THREE.MeshBasicMaterial({ color: PALETTE.ink }));
      eye.position.set(0.3, 1.15, side * 0.12);
      const foot = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 8), material(PALETTE.ink));
      foot.position.set(0.05, 0.08, side * 0.15);
      foot.name = side < 0 ? 'left' : 'right';
      this.body.add(eye, foot);
    }
    for (let index = 0; index < 3; index++) {
      const piece = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.07, 0.2 - index * 0.03), material(PALETTE.mover));
      this.scarf.push(piece);
      this.body.add(piece);
    }
    this.body.traverse((part) => { part.castShadow = true; });
    this.player.add(this.body);
  }

  /** La festa al traguardo: il personaggio salta, la telecamera gira, la città accende le lanterne. */
  celebrate(): void {
    this.party = 0;
    this.skyLanterns.visible = true;
    this.burst('collect');
  }

  private raiseLanterns(seconds: number): void {
    const [matrix, random] = [new THREE.Matrix4(), scatter(21)];
    const { x, y, z } = this.lantern!.position;
    for (let index = 0; index < SKY_LANTERNS; index++) {
      const [angle, distance, delay, speed, size] = [random() * Math.PI * 2, 4 + 34 * Math.sqrt(random()), random() * 1.8, 1.8 + random() * 2, 0.8 + random() * 0.7];
      const age = Math.max(0, seconds - delay);
      const sway = Math.sin(seconds * 1.3 + index) * 0.35;
      // Partono sotto i tetti: prima di alzarsi non si vedono.
      matrix.makeScale(size, size, size).setPosition(x + Math.cos(angle) * distance + sway, y - 9 + age * speed * 2.4, z + Math.sin(angle) * distance);
      this.skyLanterns.setMatrixAt(index, matrix);
    }
    this.skyLanterns.instanceMatrix.needsUpdate = true;
  }

  /** Costruisce il livello, al posto di quello precedente. */
  load(level: Level): void {
    this.world.traverse((part) => { if (part instanceof THREE.Mesh) part.geometry.dispose(); });
    this.scene.remove(this.world);
    this.world = new THREE.Group();
    this.scene.add(this.world);
    this.movers.clear();
    this.coins.clear();
    const { scene, rules } = level;
    const moving = new Set(rules.movers.map(({ entity_id }) => entity_id));
    const [hazards, coins] = [new Set(rules.hazard_ids), new Set(rules.collectible_ids)];
    this.tops = [];
    scene.entities.forEach((entity, index) => {
      const [x, y, z] = entity.transform.position;
      const [w, h, d] = entity.transform.scale;
      let piece: THREE.Object3D;
      if (entity.id === rules.goal_id) piece = this.lantern = this.buildLantern(h);
      else if (hazards.has(entity.id)) piece = this.buildSpikes(entity);
      else if (coins.has(entity.id)) this.coins.set(entity.id, (piece = this.buildCoin()));
      else {
        piece = moving.has(entity.id) ? this.buildMover(entity) : this.buildRoof(entity, index);
        this.tops.push({ id: entity.id, x, z, w, d, y: y + h / 2 });
        if (moving.has(entity.id)) this.movers.set(entity.id, piece);
      }
      piece.position.set(x, y, z);
      piece.userData['home'] = piece.position.clone();
      this.world.add(piece);
    });
    this.buildCity(level);
    const first = scene.entities.find(({ id }) => id === 'platform_01')!.transform.position;
    this.yaw = Math.atan2(first[2] - rules.player_spawn[2], first[0] - rules.player_spawn[0]);
    this.facing = this.yaw;
    this.pitch = 0;
    this.focus.set(...rules.player_spawn);
    this.party = null;
    this.skyLanterns.visible = false;
  }

  private buildRoof(entity: Entity, index: number): THREE.Object3D {
    const [w, h, d] = entity.transform.scale;
    const ledge = entity.material_id === 'mat_ledge';
    const group = new THREE.Group();
    const roof = this.textures.tiles.clone();
    roof.repeat.set(w / 1.6, d / 1.6);
    const slab = new THREE.Mesh(new THREE.BoxGeometry(w, 0.4, d), new THREE.MeshStandardMaterial({ color: ledge ? PALETTE.ledge : PALETTE.roof, map: roof, roughness: 0.85 }));
    slab.position.y = h / 2 - 0.2;
    // Un bordo chiaro stacca la piattaforma dal vuoto: si capisce subito dove finisce.
    const rim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.12, 0.16, d + 0.12), new THREE.MeshStandardMaterial({ color: ledge ? 0x7fd0c4 : PALETTE.roofLight, roughness: 0.8 }));
    rim.position.y = h / 2 - 0.32;
    const facade = this.textures.windows.clone();
    const lit = this.textures.lit.clone();
    for (const texture of [facade, lit]) {
      texture.repeat.set(Math.max(1, Math.round(w / 2.6)) / 2, FACADE_HEIGHT / 10.4);
      texture.offset.set((index % 4) / 4, (index % 3) / 4);
    }
    const walls = new THREE.Mesh(new THREE.BoxGeometry(w - 0.3, FACADE_HEIGHT, d - 0.3), new THREE.MeshStandardMaterial({ color: FACADES[index % FACADES.length]!, map: facade, emissive: 0xffffff, emissiveMap: lit, emissiveIntensity: 0.85, roughness: 0.95 }));
    walls.position.y = h / 2 - 0.4 - FACADE_HEIGHT / 2;
    for (const part of [slab, rim, walls]) part.receiveShadow = part.castShadow = true;
    group.add(walls, rim, slab);
    return group;
  }

  private buildMover(entity: Entity): THREE.Object3D {
    const [w, h, d] = entity.transform.scale;
    const group = new THREE.Group();
    const deck = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color: PALETTE.mover, roughness: 0.6 }));
    const keel = new THREE.Mesh(new THREE.SphereGeometry(0.5, 20, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), new THREE.MeshStandardMaterial({ color: PALETTE.coat, roughness: 0.6 }));
    keel.scale.set(w * 0.8, 1.6, d * 0.8);
    keel.position.y = -h / 2;
    for (const part of [deck, keel]) part.receiveShadow = part.castShadow = true;
    group.add(deck, keel);
    return group;
  }

  private buildSpikes(entity: Entity): THREE.Object3D {
    const [w, h, d] = entity.transform.scale;
    const group = new THREE.Group();
    const material = new THREE.MeshStandardMaterial({ color: PALETTE.hazard, roughness: 0.35, metalness: 0.3 });
    const long = Math.max(w, d);
    const count = Math.max(2, Math.round(long / 0.42));
    for (let index = 0; index < count; index++) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.2, h * 1.5, 8), material);
      const along = ((index + 0.5) / count - 0.5) * long;
      spike.position.set(w > d ? along : 0, h * 0.25, w > d ? 0 : along);
      spike.castShadow = true;
      group.add(spike);
    }
    return group;
  }

  private buildCoin(): THREE.Object3D {
    const group = new THREE.Group();
    const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.1, 28), new THREE.MeshStandardMaterial({ color: PALETTE.coin, emissive: 0xb06a00, roughness: 0.3, metalness: 0.4 }));
    coin.rotation.x = Math.PI / 2;
    coin.castShadow = true;
    group.add(coin);
    return group;
  }

  private buildLantern(height: number): THREE.Object3D {
    const group = new THREE.Group();
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, height, 12), new THREE.MeshStandardMaterial({ color: PALETTE.ink, roughness: 0.6 }));
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.5, 24, 16), new THREE.MeshBasicMaterial({ color: 0xfff0b8 }));
    lamp.scale.y = 1.2;
    lamp.position.y = height / 2 + 0.3;
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.9, 40, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0xffe9a8, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    beam.position.y = 20 - height / 2;
    const glow = new THREE.PointLight(0xffd27a, 30, 14);
    glow.position.y = height / 2 + 0.3;
    group.add(post, lamp, beam, glow);
    return group;
  }

  /** Case lontane: danno profondità e non si possono raggiungere. */
  private buildCity(level: Level): void {
    const { min, max } = level.scene.bounds;
    const [cx, cz] = [(min[0] + max[0]) / 2, (min[2] + max[2]) / 2];
    const random = scatter(level.scene.seed + 11);
    const [boxes, count] = [new THREE.BoxGeometry(1, 1, 1), 260];
    const city = new THREE.InstancedMesh(boxes, new THREE.MeshStandardMaterial({ roughness: 1 }), count);
    const [matrix, color] = [new THREE.Matrix4(), new THREE.Color()];
    const reach = Math.max(max[0] - min[0], max[2] - min[2]) / 2;
    for (let index = 0; index < count; index++) {
      const near = index < 110;
      const [angle, distance] = [random() * Math.PI * 2, near ? Math.sqrt(random()) * reach : reach * 0.9 + 15 + random() * 80];
      const [w, d] = [4 + random() * 7, 4 + random() * 7];
      const top = near ? min[1] - 4 - random() * 7 : min[1] + random() * 16;
      matrix.makeScale(w, 160, d).setPosition(cx + Math.cos(angle) * distance, top - 80, cz + Math.sin(angle) * distance);
      city.setMatrixAt(index, matrix);
      city.setColorAt(index, color.setHex(FACADES[index % FACADES.length]!).offsetHSL(0, -0.05, random() * 0.12));
    }
    this.world.add(city);
  }

  /** Quanto si guarda dall'alto adesso. */
  get height(): number {
    return this.tilt + this.pitch;
  }

  turn(dx: number, dy: number): void {
    this.yaw += dx * 0.006;
    this.pitch = Math.max(-0.5, Math.min(0.7, this.pitch + dy * 0.004));
  }

  burst(kind: 'land' | 'collect' | 'death'): void {
    const color = kind === 'collect' ? PALETTE.coin : kind === 'death' ? PALETTE.coat : PALETTE.cream;
    let left = kind === 'land' ? 7 : 14;
    for (const puff of this.puffs) {
      if (puff.life > 0 || left-- <= 0) continue;
      const angle = Math.random() * Math.PI * 2;
      const speed = kind === 'land' ? 1.8 : 3.2;
      puff.life = 0.5;
      puff.velocity.set(Math.cos(angle) * speed, kind === 'land' ? 0.8 : 1 + Math.random() * 3, Math.sin(angle) * speed);
      puff.mesh.position.copy(this.player.position);
      (puff.mesh.material as THREE.MeshBasicMaterial).color.setHex(color);
      puff.mesh.visible = true;
    }
    this.squash = kind === 'land' ? 0.72 : this.squash;
  }

  /** `blend` è la frazione di passo trascorsa, per un movimento fluido a ogni frequenza di schermo. */
  render(sim: GameSimulation, before: GameState, blend: number, seconds: number, dt: number, steering: boolean): void {
    const { state } = sim;
    const jumped = Math.hypot(state.position[0] - before.position[0], state.position[2] - before.position[2]) > 1;
    const mix = (axis: 0 | 1 | 2) => (jumped ? state.position[axis] : before.position[axis] + (state.position[axis] - before.position[axis]) * blend);
    if (this.party !== null) this.party += dt;
    const joy = this.party === null ? 0 : Math.abs(Math.sin(this.party * 5.2));
    const feet = mix(1) - PLAYER.height / 2 - 0.02;
    this.player.position.set(mix(0), feet + joy * 0.7, mix(2));

    const tick = before.tick + (state.tick - before.tick) * blend;
    for (const [id, piece] of this.movers) {
      const shift = sim.moverOffset(id, tick)!;
      piece.position.copy(piece.userData['home'] as THREE.Vector3).add(new THREE.Vector3(...shift));
    }
    for (const [id, coin] of this.coins) {
      coin.visible = !state.collected.includes(id);
      coin.rotation.y = seconds * 2.4;
      coin.position.y = (coin.userData['home'] as THREE.Vector3).y + Math.sin(seconds * 3) * 0.08;
    }
    if (this.lantern) this.lantern.children[1]!.scale.setScalar(1 + Math.sin(seconds * 2.5) * 0.05 + (this.party === null ? 0 : 0.35 * Math.min(1, this.party * 2)));
    if (this.party !== null) this.raiseLanterns(this.party);

    const [vx, vy, vz] = state.velocity;
    // Alla festa la partita è ferma, ma la velocità resta quella dell'ultimo passo.
    const pace = this.party === null ? Math.hypot(vx, vz) : 0;
    if (pace > 0.4) this.facing += turnTo(this.facing, Math.atan2(vz, vx)) * Math.min(1, dt * 14);
    // Se chi gioca non tocca la vista, la telecamera si riallinea da sola alla corsa.
    if (pace > 2 && steering) {
      const difference = turnTo(this.yaw, Math.atan2(vz, vx));
      if (Math.abs(difference) < 2.3) this.yaw += difference * Math.min(1, dt * 1.7);
    }
    this.squash += (1 - this.squash) * Math.min(1, dt * 11);
    if (this.party !== null) this.facing += dt * 5.2;
    const stretch = state.grounded ? this.squash : 1 + Math.min(0.16, Math.abs(vy) * 0.014);
    this.body.scale.set(1 / Math.sqrt(stretch), stretch, 1 / Math.sqrt(stretch));
    this.body.rotation.set(0, -this.facing, 0);
    const stride = state.grounded ? Math.sin(seconds * 17) * Math.min(1, pace / 6) : 0.5;
    this.body.getObjectByName('left')!.position.x = 0.05 + stride * 0.24;
    this.body.getObjectByName('right')!.position.x = 0.05 - stride * 0.24;
    this.scarf.forEach((piece, index) => {
      piece.position.set(-0.28 - index * 0.25, 0.9 + index * (pace * 0.012 - 0.07 - vy * 0.012) + Math.sin(seconds * 9 - index) * 0.03, 0);
    });

    const below = this.tops.filter(({ id, x, z, w, d, y }) => {
      const shift = sim.moverOffset(id, tick) ?? [0, 0, 0];
      return Math.abs(this.player.position.x - x - shift[0]) < w / 2 && Math.abs(this.player.position.z - z - shift[2]) < d / 2 && y + shift[1] <= feet + 0.3;
    }).map(({ id, y }) => y + (sim.moverOffset(id, tick)?.[1] ?? 0));
    this.blob.visible = below.length > 0;
    if (below.length > 0) this.blob.position.set(this.player.position.x, Math.max(...below) + 0.02, this.player.position.z);

    for (const puff of this.puffs) {
      if (puff.life <= 0) continue;
      puff.life -= dt;
      puff.velocity.y -= dt * 5;
      puff.mesh.position.addScaledVector(puff.velocity, dt);
      puff.mesh.scale.setScalar(Math.max(0.01, puff.life * 2.4));
      puff.mesh.visible = puff.life > 0;
    }

    // Il punto seguito dalla telecamera insegue il giocatore: in verticale con più calma, per non ballare a ogni salto.
    this.focus.x += (this.player.position.x - this.focus.x) * Math.min(1, dt * 12);
    this.focus.z += (this.player.position.z - this.focus.z) * Math.min(1, dt * 12);
    this.focus.y += (feet - this.focus.y) * Math.min(1, dt * (feet < this.focus.y ? 7 : 3.5));
    // Durante la festa la telecamera si abbassa e si allontana, per far entrare il cielo.
    const ease = this.party === null ? 0 : 1 - Math.exp(-this.party * 1.6);
    const tilt = this.height - ease * 0.4;
    const distance = 7.9 + ease * 2.6;
    this.camera.position.set(this.focus.x - Math.cos(this.yaw) * Math.cos(tilt) * distance, this.focus.y + 0.6 + Math.sin(tilt) * distance, this.focus.z - Math.sin(this.yaw) * Math.cos(tilt) * distance);
    this.camera.lookAt(this.focus.x + Math.cos(this.yaw) * 2.5, this.focus.y + 0.9, this.focus.z + Math.sin(this.yaw) * 2.5);
    this.sky.position.copy(this.camera.position);
    this.sun.target.position.copy(this.focus);
    this.sun.position.copy(this.focus).add(new THREE.Vector3(24, 28, 14));
    this.renderer.render(this.scene, this.camera);
  }
}

/** Differenza più breve tra due angoli. */
function turnTo(from: number, to: number): number {
  const difference = (to - from) % (Math.PI * 2);
  return difference > Math.PI ? difference - Math.PI * 2 : difference < -Math.PI ? difference + Math.PI * 2 : difference;
}
