/** La plancia in una cartella, da guardare altrove: stessi file, stessi indirizzi, nessun comando. */
import { copyFileSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Desk } from './overview.ts';
import { pageFiles } from './page.ts';

export interface SnapshotReport { files: string[]; left_out: string[] }

/** I file più grandi di `largest` restano fuori: chi ospita la pagina ha un limite. */
export async function takeSnapshot(root: string, folders: string[], out: string, largest = 30_000_000): Promise<SnapshotReport> {
  rmSync(out, { recursive: true, force: true });
  const desk = new Desk(root, folders);
  const overview = desk.overview(false);
  const files: string[] = [];
  const put = (name: string, write: (path: string) => void) => { const path = join(out, name); mkdirSync(join(path, '..'), { recursive: true }); write(path); files.push(name); };
  for (const [name, content] of Object.entries(await pageFiles())) put(name, (path) => writeFileSync(path, content));
  const left_out: string[] = [];
  for (const { id, kind, path, bytes, title } of desk.materials()) {
    if (bytes > largest) left_out.push(title);
    else put(`data/${kind === 'documento' ? 'doc' : 'media'}/${id}`, (target) => copyFileSync(path, target));
  }
  for (const project of overview.projects) project.materials = project.materials.filter(({ bytes }) => bytes <= largest);
  put('data/overview.json', (path) => writeFileSync(path, JSON.stringify(overview)));
  return { files, left_out };
}
