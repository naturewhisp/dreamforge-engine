/** Fotografa un livello per il Critic: viste d'insieme e viste di gioco lungo il percorso. */
import { mkdirSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { Level, Snapshot } from '@dreamforge/engine-web';
import { levelViews, type SnapshotRenderer } from '@dreamforge/engine-web/render';
import type { Passage } from './kernel/evaluate.ts';

export interface PictureRequest { run_id: string; attempt_id: string; level: Level; passages: Passage[] }
export interface Photographer {
  take(request: PictureRequest): Promise<Snapshot>;
  /** Dove stanno i file. Si ricava dagli ID, così il registro non contiene percorsi e si può spostare. */
  folder(run_id: string, attempt_id: string): string;
  /** Le immagini occupano disco come il registro, quindi contano nel budget. */
  sizeMb(): number;
}

const sizeOf = (folder: string): number => readdirSync(folder, { recursive: true, encoding: 'utf8' }).reduce((sum, file) => sum + statSync(join(folder, file)).size, 0) / 1e6;

export function photographer(renderer: SnapshotRenderer, root: string): Photographer {
  const folder = (run_id: string, attempt_id: string): string => join(root, run_id, attempt_id);
  mkdirSync(root, { recursive: true });
  let size = sizeOf(root);
  return {
    folder,
    sizeMb: () => size,
    async take({ run_id, attempt_id, level: { scene }, passages }) {
      const directory = folder(run_id, attempt_id);
      const snapshot = await renderer.snapshot({ scene, cameras: levelViews(scene, passages), directory, snapshotId: `snap_${attempt_id}` });
      size += sizeOf(directory);
      return snapshot;
    },
  };
}
