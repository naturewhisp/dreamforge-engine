/**
 * Mettere alla prova una skill, con e senza (ADR-045, ricerca 008).
 *   node benchmarks/skills/cli.ts prepare <skill> <cartella> [--with]   prepara una copia; con --with ci mette la skill
 *   node benchmarks/skills/cli.ts score <skill> <cartella>…             dice che cosa è stato fatto bene in ogni consegna
 */
import { basename, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import * as close from './chiudi_modifica.ts';
import * as write from './scrivi_regola.ts';

const TASKS = { 'chiudi-modifica': close, 'scrivi-regola': write };
const { values, positionals: [action, name = '', ...folders] } = parseArgs({ allowPositionals: true, options: { with: { type: 'boolean', default: false } } });
const task = TASKS[name as keyof typeof TASKS];
if (!task || folders.length === 0 || !['prepare', 'score'].includes(action ?? '')) {
  console.error('Uso: node benchmarks/skills/cli.ts prepare|score <chiudi-modifica|scrivi-regola> <cartella>… [--with]');
  process.exit(2);
}
for (const folder of folders.map((path) => resolve(path))) {
  if (action === 'prepare') {
    task.prepare(folder, values.with ? { skill: name } : {});
    console.log(folder);
  } else console.log(JSON.stringify({ folder: basename(folder), ...task.score(folder) }));
}
