/**
 * Disegna molti snapshot di fila: serve a misurare velocità e memoria e a cercare cadute del browser.
 *
 * Uso: `npm run snapshot:endurance -- [quanti] [versions.json di un gioco]`
 * Per la VRAM: lanciarlo mentre in un altro terminale gira `npm run vram -- --label renderer --seconds 60`.
 */
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { playtest, type Level } from '@dreamforge/engine-web';
import { levelViews, SnapshotRenderer } from '@dreamforge/engine-web/render';

const count = Number(process.argv[2] ?? 200);
const versions = JSON.parse(readFileSync(process.argv[3] ?? new URL('../examples/demo_game/levels/versions.json', import.meta.url), 'utf8')) as { level: Level }[];
const subjects = versions.map(({ level }) => ({ scene: level.scene, cameras: levelViews(level.scene, playtest(level, { trials: 0 }).edges) }));
const directory = mkdtempSync(join(tmpdir(), 'endurance-'));
const renderer = new SnapshotRenderer();
const times: number[] = [];
let failures = 0;
let adapter = '';
try {
  for (let index = 0; index < count; index++) {
    const start = performance.now();
    try {
      ({ adapter } = (await renderer.snapshot({ ...subjects[index % subjects.length]!, directory, snapshotId: `snap_${index}` })).renderer);
      times.push(performance.now() - start);
    } catch (error) {
      failures++;
      console.error(`snapshot ${index}: ${(error as Error).message}`);
    }
  }
} finally {
  await renderer.close();
  rmSync(directory, { recursive: true, force: true });
}
const sorted = times.sort((a, b) => a - b);
const at = (part: number): string => `${Math.round(sorted[Math.floor((sorted.length - 1) * part)] ?? 0)} ms`;
console.log(`${times.length} snapshot da ${subjects[0]!.cameras.length} viste, ${failures} falliti, browser avviato ${renderer.starts} volte`);
console.log(`Tempo per snapshot: mediana ${at(0.5)}, 95% entro ${at(0.95)}, massimo ${at(1)}`);
console.log(`Disegnati con ${adapter}`);
process.exitCode = failures > 0 ? 1 : 0;
