/**
 * Mettere alla prova una skill, con e senza (ADR-045, ricerca 008).
 *   node benchmarks/skills/cli.ts prepare <compito> <cartella> [--with v2/scrivi-regola]   prepara una copia, con o senza skill
 *   node benchmarks/skills/cli.ts score <compito> <cartella>…                              dice che cosa è stato fatto bene
 * Compiti: parole e forno, serviti a correggere le skill; ruoli e biblioteca, per giudicarle.
 */
import { basename, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { parole } from './chiudi_modifica.ts';
import { ruoli } from './chiudi_modifica_2.ts';
import { biblioteca, forno } from './scrivi_regola.ts';

const TASKS = { parole, ruoli, forno, biblioteca };
const { values, positionals: [action, name = '', ...folders] } = parseArgs({ allowPositionals: true, options: { with: { type: 'string' } } });
const task = TASKS[name as keyof typeof TASKS];
if (!task || folders.length === 0 || !['prepare', 'score'].includes(action ?? '')) {
  console.error(`Uso: node benchmarks/skills/cli.ts prepare|score <${Object.keys(TASKS).join('|')}> <cartella>… [--with v2/scrivi-regola]`);
  process.exit(2);
}
for (const folder of folders.map((path) => resolve(path))) {
  if (action === 'prepare') {
    task.prepare(folder, values.with ? { skill: values.with } : {});
    console.log(folder);
  } else console.log(JSON.stringify({ folder: basename(folder), ...task.score(folder) }));
}
