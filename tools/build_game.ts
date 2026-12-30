/** Controlla un gioco e ne costruisce la pagina. Uso: `npm run build:game -- <cartella del gioco> [--out <cartella>]`. */
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { buildGame } from './game.ts';

const { values, positionals: [folder] } = parseArgs({ allowPositionals: true, options: { out: { type: 'string' } } });
if (!folder) {
  console.error('serve la cartella del gioco, per esempio examples/demo_game');
  process.exit(2);
}
const out = values.out ?? join(folder, 'dist');
const { title, versions, trial } = await buildGame(folder, out);
console.log(`${title}: ${versions.length} versioni${trial?.open ? ` e la prova ${trial.trial_id}` : ''}. Pagina pronta in ${out}`);
