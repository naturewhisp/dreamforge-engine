/** Rigenera `contracts/conformance/`. Uso: `npm run conformance:generate`. */
import { readFileSync, writeFileSync } from 'node:fs';
import { buildFile, type ConformanceFile } from './cases.ts';
import { calibrationScenes, verificationScenes } from './scenes.ts';

const root = new URL('../../contracts/', import.meta.url);

export function generate(): ConformanceFile[] {
  const catalog = JSON.parse(readFileSync(new URL('class_catalog.json', root), 'utf8'));
  return [
    ...calibrationScenes().map((base) => buildFile(base, 'calibration', catalog)),
    ...verificationScenes().map((base) => buildFile(base, 'verification', catalog)),
  ];
}

export const serialize = (file: ConformanceFile): string => `${JSON.stringify(file, null, 1)}\n`;

if (process.argv[1]?.endsWith('generate.ts')) {
  for (const file of generate()) writeFileSync(new URL(`conformance/${file.scene.scene_id}.json`, root), serialize(file));
}
