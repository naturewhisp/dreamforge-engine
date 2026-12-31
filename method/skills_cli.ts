/**
 * Le skill di un progetto sono in regola, e quali devono ancora dimostrare di servire?
 * Uso: `npm run skills [-- <registro>] [--accept <nome>]`. Esce con 1 se c'è qualcosa da sistemare.
 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { parseArgs } from 'node:util';
import { accept, checkSkills, type Registry } from './skills.ts';

const { values, positionals } = parseArgs({ allowPositionals: true, options: { accept: { type: 'string' } } });
const file = positionals[0] ?? 'skills.json';
if (!existsSync(file)) { console.error(`${file} non c’è`); process.exit(2); }

if (values.accept !== undefined) {
  const { name, version, state, origin } = accept(file, values.accept);
  console.log(`${name}: versione ${version}, ${state}.${origin === 'terzi' ? ' Ora rileggila e scrivi `read`.' : ''}\n`);
}
const manifest = join(dirname(file), 'package.json');
const commands = existsSync(manifest) ? Object.keys((JSON.parse(readFileSync(manifest, 'utf8')) as { scripts?: object }).scripts ?? {}) : [];
const { skills, retired = [] } = JSON.parse(readFileSync(file, 'utf8')) as Registry;
const problems = checkSkills(file, { commands });
const waiting = skills.filter(({ state }) => state === 'in prova');
console.log(`${skills.length} skill, ${skills.filter(({ origin }) => origin === 'terzi').length} di altri, ${waiting.length} in prova, ${retired.length} ritirate`);
if (problems.length === 0) console.log('In regola.');
else {
  console.log(`\nDa sistemare:\n${problems.map(({ id, message }) => `- ${id}: ${message}`).join('\n')}`);
  process.exitCode = 1;
}
if (waiting.length > 0) console.log(`\nDevono ancora dimostrare di servire, e che cosa le smentirebbe:\n${waiting.map(({ name, refuted_if }) => `- ${name}: ${refuted_if}`).join('\n')}`);
