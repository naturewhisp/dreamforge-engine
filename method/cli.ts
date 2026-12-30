/**
 * Autodiagnosi del metodo (ADR-033): di quali strumenti ci si può fidare oggi, e che cosa conviene fare adesso.
 * Uso: `npm run method [-- <progetto>...] [--collect [file...]]`.
 * Senza progetti usa quelli elencati in `method.projects.json`. Con `--collect` prima fa raccogliere le prove al progetto,
 * con il comando che lui stesso dichiara, e gli passa i file indicati.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { DECISIVE } from './evidence.ts';
import { openProject, readings, type Reading } from './project.ts';
import { startsOf } from './race.ts';
import { PATIENCE, raceState, STAKE } from './race_state.ts';

const args = process.argv.slice(2);
const at = args.indexOf('--collect');
const files = at < 0 ? [] : args.slice(at + 1);
const named = at < 0 ? args : args.slice(0, at);
const folders: string[] = named.length > 0 ? named : existsSync('method.projects.json') ? JSON.parse(readFileSync('method.projects.json', 'utf8')) : [];
if (folders.length === 0) { console.error('indica la cartella di un progetto'); process.exit(2); }

const MARK: Record<Reading['state'], string> = { convalidato: 'FIDARSI    ', 'in prova': 'IN PROVA   ', smentito: 'NON FIDARSI', peggiorato: 'PEGGIORATO ' };
const comma = (value: number, digits: number): string => value.toFixed(digits).replace('.', ',');
const count = (value: number, [one, many]: Reading['unit']): string => `${value} ${value === 1 ? one : many}`;
const odds = ({ capital, rival }: { capital: number; rival: number }): string => {
  const [best, side] = capital >= rival ? [capital, 'a favore'] : [rival, 'contro'];
  return `${best >= 1000 ? 'oltre 1000' : comma(best, best < 10 ? 1 : 0)} a 1 ${side}`;
};
const INDENT = ' '.repeat(12);

for (const folder of folders) {
  const project = openProject(folder);
  if (at >= 0 && project.collect) {
    const [program = '', ...rest] = project.collect;
    const [command, before] = program === 'node' ? [process.execPath, ['--disable-warning=ExperimentalWarning']] : [program, []];
    const { status } = spawnSync(command, [...before, ...rest, folder, ...files], { stdio: 'inherit' });
    if (status !== 0) process.exit(status ?? 1);
  }
  const list = readings(project);
  console.log(`\n=== ${project.project} ===\nPer credere a chi giudica servono ${DECISIVE} a 1 contro la risposta banale.\n`);
  for (const reading of list) {
    const { state, name, against, data, unit, left, bet, then } = reading;
    console.log(`${MARK[state]} ${name}`);
    console.log(`${INDENT}${count(data, unit)}${bet === 'regola' ? ', nessuna eccezione ammessa' : `, ${odds(reading)} rispetto a «${against}»`}${left ? `; per decidere, circa ${count(left, unit)} in più` : ''}`);
    console.log(`${INDENT}${then}`);
  }
  if (project.races.length > 0) console.log(`\nManopole. Per girarne una bastano ${STAKE} a 1: si può tornare indietro.\n`);
  for (const { id, name, better, closed } of project.races) {
    const race = raceState(startsOf(folder, id), better);
    console.log(`${closed ? 'CHIUSA' : race.state.toUpperCase()}: ${name}`);
    console.log(`${INDENT}${closed ? `${closed}. ` : ''}${race.starts} partenze su ${PATIENCE} al massimo, ${odds(race)}`);
  }
  // Prima ciò che è rotto, poi ciò che si decide con meno dati.
  const urgent = list.filter(({ state }) => state === 'smentito' || state === 'peggiorato');
  const [near] = list.filter(({ left }) => left !== null).sort((a, b) => a.left! - b.left!);
  const open = project.races.filter(({ id, better, closed }) => !closed && raceState(startsOf(folder, id), better).state === 'in corso');
  if (urgent.length + open.length > 0 || near) console.log('\nChe cosa conviene fare adesso');
  for (const { name, then } of urgent) console.log(`- ${name}: no. ${then}`);
  if (near) console.log(`- La risposta più vicina: «${near.name}», con circa ${count(near.left!, near.unit)} in più.`);
  for (const { name } of open) console.log(`- Gara aperta: ${name}. \`npm run race -- ${folder}\` aggiunge partenze, anche di notte.`);
}
