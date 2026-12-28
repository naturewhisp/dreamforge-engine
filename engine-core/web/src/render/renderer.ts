/**
 * Disegna gli snapshot in un browser senza finestra (specifica, §5.5).
 *
 * Il browser è quello del computer: Chrome, Edge o Chromium. Se cade viene riavviato una volta, e
 * ogni tanto si riavvia comunque, perché le esecuzioni durano ore.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { chromium, type Browser, type LaunchOptions, type Page } from 'playwright-core';
import { cameraFrame, type CameraFrame } from '../camera.ts';
import { stateHash } from '../canonical.ts';
import type { Camera, Scene, Snapshot } from '../types.ts';
import { encodePng, idPalette } from './png.ts';
import { SNAPSHOT_SIZE } from './views.ts';

export const RENDERER_VERSION = '0.1.0';
const MAX_ENTITIES = 255;
const RESTART_EVERY = 500;
const TIMEOUT_MS = 30_000;

/** Ciò che la pagina sa fare. Il suo codice è in `app/snapshot.ts`. */
export interface PageRequest { scene: Scene; views: { camera: Camera; frame: CameraFrame }[]; colors: Record<string, number>; size: number }
export interface PageResult { adapter: string; views: { rgb: string; ids: string; depth: string }[] }

/** Colori e profondità in base64, come arrivano dalla pagina. */
const bytes = (text: string): Buffer => Buffer.from(text, 'base64');

export interface SnapshotRequest { scene: Scene; cameras: Camera[]; directory: string; snapshotId: string }

export class SnapshotRenderer {
  private browser: Browser | null = null;
  private page: Page | null = null;
  private script: string | null = null;
  private taken = 0;
  /** Quante volte il browser è stato avviato: più di una vuol dire che è stato riavviato. */
  starts = 0;
  private readonly options: { timeoutMs: number; restartEvery: number };

  constructor(options: { timeoutMs?: number; restartEvery?: number } = {}) {
    this.options = { timeoutMs: TIMEOUT_MS, restartEvery: RESTART_EVERY, ...options };
  }

  async open(): Promise<void> {
    if (this.page) return;
    this.script ??= await bundle();
    this.browser = await launchBrowser();
    this.starts++;
    this.page = await this.browser.newPage({ viewport: { width: SNAPSHOT_SIZE, height: SNAPSHOT_SIZE }, deviceScaleFactor: 1 });
    await this.page.setContent('<!DOCTYPE html><title>snapshot</title><style>body{margin:0}</style>');
    await this.page.addScriptTag({ content: this.script });
    this.taken = 0;
  }

  async close(): Promise<void> {
    const { browser } = this;
    this.browser = this.page = null;
    await browser?.close().catch(() => {});
  }

  /** Fa cadere il browser senza avvisare: serve alle prove di guasto. */
  async kill(): Promise<void> {
    await this.browser?.close();
  }

  async snapshot(request: SnapshotRequest): Promise<Snapshot> {
    const { scene, cameras } = request;
    if (scene.entities.length > MAX_ENTITIES) throw new Error(`${scene.entities.length} oggetti: l'immagine degli ID ne distingue al massimo ${MAX_ENTITIES}`);
    const colors = Object.fromEntries(scene.entities.map(({ id }) => id).sort().map((id, index) => [id, index + 1]));
    const message: PageRequest = { scene, views: cameras.map((camera) => ({ camera, frame: cameraFrame(camera) })), colors, size: SNAPSHOT_SIZE };
    if (this.taken >= this.options.restartEvery) await this.close();
    let result: PageResult;
    try {
      result = await this.draw(message);
    } catch {
      await this.close();
      result = await this.draw(message);
    }
    this.taken++;
    return save(request, colors, result);
  }

  private async draw(message: PageRequest): Promise<PageResult> {
    await this.open();
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error(`il renderer non risponde da ${this.options.timeoutMs / 1000} s`)), this.options.timeoutMs); });
    const work = this.page!.evaluate((request) => (globalThis as unknown as { drawSnapshot: (request: PageRequest) => PageResult }).drawSnapshot(request), message);
    work.catch(() => {});
    try {
      return await Promise.race([work, timeout]);
    } finally {
      clearTimeout(timer);
    }
  }
}

function save({ scene, cameras, directory, snapshotId }: SnapshotRequest, colors: Record<string, number>, { adapter, views }: PageResult): Snapshot {
  mkdirSync(directory, { recursive: true });
  const palette = idPalette();
  const snapshot: Snapshot = {
    schema_version: '0.1', snapshot_id: snapshotId, state_hash: stateHash(scene),
    renderer: { name: 'web', version: RENDERER_VERSION, backend: 'webgl2', adapter: adapter.slice(0, 200) || 'sconosciuto' },
    views: cameras.map((camera, index) => {
      const files = { rgb: `${camera.id}_rgb.png`, depth: `${camera.id}_depth.png`, entity_id: `${camera.id}_id.png` };
      const { rgb, ids, depth } = views[index]!;
      writeFileSync(join(directory, files.rgb), encodePng('rgb8', SNAPSHOT_SIZE, SNAPSHOT_SIZE, bytes(rgb)));
      writeFileSync(join(directory, files.depth), encodePng('gray16', SNAPSHOT_SIZE, SNAPSHOT_SIZE, bytes(depth)));
      writeFileSync(join(directory, files.entity_id), encodePng('indexed8', SNAPSHOT_SIZE, SNAPSHOT_SIZE, bytes(ids), palette));
      return { camera_id: camera.id, camera, files, entity_colors: colors };
    }),
  };
  writeFileSync(join(directory, 'snapshot.json'), `${JSON.stringify(snapshot, null, 1)}\n`);
  return snapshot;
}

async function bundle(): Promise<string> {
  const { outputFiles } = await build({ entryPoints: [fileURLToPath(new URL('../../app/snapshot.ts', import.meta.url))], bundle: true, write: false, format: 'iife', target: 'es2022', legalComments: 'none' });
  return outputFiles[0]!.text;
}

export async function launchBrowser(): Promise<Browser> {
  // Con una scheda grafica si usa quella; senza, il disegno passa al processore invece di fallire.
  const options: LaunchOptions = { headless: true, args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--force-color-profile=srgb'] };
  const chosen = process.env['DREAMFORGE_BROWSER'];
  if (chosen) return chromium.launch({ ...options, executablePath: chosen });
  const problems: string[] = [];
  for (const channel of ['chrome', 'msedge', 'chromium']) {
    try {
      return await chromium.launch({ ...options, channel });
    } catch (error) {
      problems.push(`${channel}: ${(error as Error).message.split('\n')[0]}`);
    }
  }
  throw new Error(`nessun browser utilizzabile. Installa Chrome o Edge, o indica un eseguibile in DREAMFORGE_BROWSER.\n${problems.join('\n')}`);
}
