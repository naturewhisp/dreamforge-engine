/**
 * Sceglie tre momenti di un ciclo di miglioramento (inizio, metà, fine) per la pagina del gioco.
 * Uso: `node agent-runtime/src/export_versions.ts <cartella del ciclo> <concept> <file di uscita>`.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { GameConcept } from '@dreamforge/engine-web';
import { compile, type Blueprint } from './blueprint.ts';
import { measureVersion } from './version.ts';

const [run, conceptFile, out] = process.argv.slice(2);
if (!run || !conceptFile || !out) {
  console.error('servono: cartella del ciclo, concept, file di uscita');
  process.exit(2);
}
const concept: GameConcept = JSON.parse(readFileSync(conceptFile, 'utf8'));
const history: { versions: { iteration: number; total: number; blueprint: Blueprint }[] } = JSON.parse(readFileSync(join(run, 'history.json'), 'utf8'));
const { versions } = history;
const [first, last] = [versions[0]!, versions.at(-1)!];
const halfway = (first.total + last.total) / 2;
const middle = versions.reduce((best, version) => (Math.abs(version.total - halfway) < Math.abs(best.total - halfway) ? version : best));

const exported = [['Prima', first], ['A metà', middle], ['Ultima', last]].map(([label, version]) => {
  const { iteration, blueprint } = version as (typeof versions)[number];
  return measureVersion(label as string, iteration, compile(blueprint, concept, `level_${String(iteration).padStart(3, '0')}`), concept);
});
writeFileSync(out, `${JSON.stringify(exported)}\n`);
console.log(exported.map(({ label, iteration, total }) => `${label}: tentativo ${iteration}, voto ${total}`).join('\n'));
