/**
 * Sceglie tre momenti di un ciclo di miglioramento (inizio, metà, fine) per la pagina del gioco.
 * Uso: `node agent-runtime/src/export_versions.ts <cartella del ciclo> <concept> <file di uscita>`.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { evaluateLevel, levelHash, tour, type GameConcept, type Input } from '@dreamforge/engine-web';
import { compile, type Blueprint } from './blueprint.ts';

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

/** Comandi uguali di seguito diventano una sola voce con il numero di passi. */
function compress(tape: Input[]): [number, number, number, number][] {
  const runs: [number, number, number, number][] = [];
  for (const { x, z, jump } of tape) {
    const previous = runs.at(-1);
    if (previous && previous[0] === x && previous[1] === z && previous[2] === Number(jump)) previous[3]++;
    else runs.push([x, z, Number(jump), 1]);
  }
  return runs;
}

const exported = [['Prima', first], ['A metà', middle], ['Ultima', last]].map(([label, version]) => {
  const { iteration, blueprint } = version as (typeof versions)[number];
  const level = compile(blueprint, concept, `level_${String(iteration).padStart(3, '0')}`);
  // Si rimisura con altri errori simulati: il voto del ciclo premia anche i colpi di fortuna.
  const card = evaluateLevel(level, concept, { seed: 99, trials: 60 });
  if (!card.playtest?.completable) throw new Error(`la versione ${iteration} non si può finire`);
  const { tape, duration_s } = card.playtest;
  // La strada breve prova che si può finire; il giro completo è la partita da guardare.
  const full = tour(level)!;
  return { label, iteration, total: card.total, aspects: card.aspects, duration_s, level_hash: levelHash(level), level, tape: compress(tape), tour: { tape: compress(full.tape), duration_s: full.duration_s, collected: full.collected.length } };
});
writeFileSync(out, `${JSON.stringify(exported)}\n`);
console.log(exported.map(({ label, iteration, total }) => `${label}: tentativo ${iteration}, voto ${total}`).join('\n'));
