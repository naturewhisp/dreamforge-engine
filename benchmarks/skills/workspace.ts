/**
 * Una copia del repository per mettere alla prova una skill, con e senza (ADR-045). Le due copie sono identiche, tranne la
 * skill: da entrambe si toglie tutto ciò che la nomina, e questa cartella, dove ci sono le soluzioni.
 */
import { spawnSync } from 'node:child_process';
import { copyFileSync, cpSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = fileURLToPath(new URL('../..', import.meta.url));
const HIDDEN = /^(node_modules$|\.claude\/|skills\.json$|skills\/|method\/(test\/)?skills|benchmarks\/skills\/|docs\/ricerche\/008|adapters\/test\/projects)/;

// Dentro una prova, `node --test` non dice se è fallito: questa variabile gli fa credere di essere un figlio.
const { NODE_TEST_CONTEXT: _, ...env } = process.env;
export function run(folder: string, command: string, args: string[]): { status: number | null; text: string } {
  const { status, stdout, stderr } = spawnSync(command, args, { cwd: folder, encoding: 'utf8', env });
  return { status, text: `${stdout}${stderr}` };
}
export const node = (folder: string, ...args: string[]) => run(folder, process.execPath, ['--disable-warning=ExperimentalWarning', ...args]);
export const git = (folder: string, ...args: string[]) => {
  const { status, text } = run(folder, 'git', ['-c', 'user.name=Un collega', '-c', 'user.email=collega@example.org', '-c', 'core.autocrlf=false', ...args]);
  if (status !== 0) throw new Error(`git ${args.join(' ')}\n${text}`);
  return text;
};
/** Cambia un testo che c'è una volta sola: se il repository è cambiato, meglio accorgersene qui. */
export function edit(folder: string, file: string, ...changes: [from: string, to: string][]): void {
  const path = join(folder, file);
  let text = readFileSync(path, 'utf8').replaceAll('\r\n', '\n');
  for (const [from, to] of changes) {
    if (text.split(from).length !== 2) throw new Error(`${file}: «${from.slice(0, 60)}» compare ${text.split(from).length - 1} volte`);
    text = text.replace(from, () => to);
  }
  writeFileSync(path, text);
}
export function put(folder: string, file: string, text: string): void {
  mkdirSync(dirname(join(folder, file)), { recursive: true });
  writeFileSync(join(folder, file), text);
}

/** Un compito per mettere alla prova una skill: si prepara una copia, e si dice che cosa è stato fatto bene in quella consegnata. */
export interface Task<Checks extends string, Options extends object> {
  prepare(folder: string, options?: Options & { skill?: string }): void;
  score(folder: string): Record<Checks, boolean>;
}

/** `skill`, per esempio `v2/scrivi-regola`, ne mette una nella copia fin dal primo commit: la modifica da guardare è la stessa con e senza. */
export function copyOf(folder: string, skill?: string): void {
  const files = run(root, 'git', ['ls-files', '-co', '--exclude-standard']).text.split('\n').filter((file) => file !== '' && !HIDDEN.test(file) && !/\.(mp4|mp3|png|jpg)$/.test(file));
  for (const file of files) {
    mkdirSync(dirname(join(folder, file)), { recursive: true });
    copyFileSync(join(root, file), join(folder, file));
  }
  symlinkSync(join(root, 'node_modules'), join(folder, 'node_modules'), 'junction');
  const without = (file: string, lines: RegExp) => writeFileSync(join(folder, file), readFileSync(join(folder, file), 'utf8').split(/\r?\n/).filter((line) => !lines.test(line)).join('\n'));
  without('AGENTS.md', /npm run skills|\.claude\/skills|`skills\//);
  without('docs/README_agent_native_graphics_engine_docs.md', /skills/);
  without('docs/02_roadmap_implementazione_agent_native_graphics_engine.md', /ADR-045/);
  without('docs/05_ricerca_e_fonti.md', /^\| F7\d \|/);
  // Ciò che si è corretto grazie alle prove non entra nella copia: svelerebbe l'errore di cui la skill non parla.
  const standard = join(folder, 'method/test/standard.test.ts');
  const tests = readFileSync(standard, 'utf8').replaceAll('\r\n', '\n');
  const before = tests.replace(/test\('chi deve ricordare una regola[\s\S]*?\n\}\);\n\n/, '');
  if (before === tests) throw new Error('standard.test.ts: la prova su chi deve ricordare una regola non c’è più, o ha un altro nome');
  writeFileSync(standard, before);
  edit(folder, 'method/standard.ts', ['(\\`"for": []\\`)', '(\\`for\\` vuoto)']);
  edit(folder, 'docs/10_regole_di_progetto.md', ['forse nessuno: `"for": []`. Attenzione: se `for` **manca**, la regola vale per tutti e occupa un posto in ogni ruolo.', 'forse nessuno: `for` vuoto.']);
  const decisions = join(folder, 'docs/03_adr_decisioni_architetturali.md');
  writeFileSync(decisions, readFileSync(decisions, 'utf8').replaceAll('\r\n', '\n').replace(/\| 045 \|.*\n/, '').replace(/\n---\n\n## ADR-045:[\s\S]*?(?=\n---\n\n## |$)/, '\n'));
  const manifest = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8')) as { scripts: Record<string, string> };
  delete manifest.scripts.skills;
  // Le altre prove durano minuti e qui non c'entrano.
  manifest.scripts.test = 'node --disable-warning=ExperimentalWarning --test "method/**/*.test.ts"';
  put(folder, 'package.json', `${JSON.stringify(manifest, null, 2)}\n`);
  if (skill) {
    const place = join(folder, '.claude/skills', basename(skill));
    cpSync(join(root, 'benchmarks/skills/texts', skill), place, { recursive: true });
    const page = join(place, 'SKILL.md');
    writeFileSync(page, readFileSync(page, 'utf8').replaceAll('](../../../../../docs/', '](../../../docs/'));
  }
  git(folder, 'init', '-q', '-b', 'main');
  writeFileSync(join(folder, '.git/info/exclude'), 'node_modules\n');
  git(folder, 'add', '-A');
  git(folder, 'commit', '-q', '-m', 'Punto di partenza');
}
