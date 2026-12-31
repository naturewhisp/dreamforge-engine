import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { appendEvidence, knownEvidence, openProject, readings } from '../../method/project.ts';
import { gather } from '../levels/collect.ts';

const root = fileURLToPath(new URL('../..', import.meta.url));
const folder = mkdtempSync(join(tmpdir(), 'progetti-'));
after(() => rmSync(folder, { recursive: true, force: true }));

test('ogni progetto dichiarato si legge, e il suo diario è in regola', () => {
  const projects = JSON.parse(readFileSync(join(root, 'method.projects.json'), 'utf8')) as string[];
  assert.ok(projects.length >= 2, 'il metodo serve a più di un mestiere');
  for (const project of projects) for (const { id, data, version } of readings(openProject(join(root, project)))) assert.ok(data > 0 || version > 1, `${project}, ${id}: nessuna prova`);
});

test('le regole di ogni progetto rispettano lo standard, esempi misurati compresi', () => {
  for (const project of JSON.parse(readFileSync(join(root, 'method.projects.json'), 'utf8')) as string[]) {
    const { status, stdout, stderr } = spawnSync(process.execPath, ['--disable-warning=ExperimentalWarning', 'method/rules_cli.ts', project], { cwd: root, encoding: 'utf8' });
    assert.equal(status, 0, `${project}\n${stdout}${stderr}`);
  }
});

test('l’esempio che la skill «scrivi-regola» fa copiare è una regola che passa', () => {
  const page = readFileSync(join(root, '.claude/skills/scrivi-regola/SKILL.md'), 'utf8').replaceAll('\r\n', '\n');
  const sample = JSON.parse(/```json\n([\s\S]*?)```/.exec(page)![1]!) as object;
  const real = join(root, 'examples/tetti-al-tramonto');
  const copy = join(folder, 'esempio');
  cpSync(real, copy, { recursive: true, filter: (path) => !/[\\/](dist|music|playtests)$/.test(path) });
  const rules = JSON.parse(readFileSync(join(real, 'rules.json'), 'utf8')) as object;
  writeFileSync(join(copy, 'rules.json'), JSON.stringify({ ...rules, rules: [sample], retired: [] }));
  const { status, stdout, stderr } = spawnSync(process.execPath, ['--disable-warning=ExperimentalWarning', 'method/rules_cli.ts', copy], { cwd: root, encoding: 'utf8' });
  assert.equal(status, 0, `${stdout}${stderr}`);
});

test('dalle partite vere: gli strumenti sono in prova, e raccogliere due volte non cambia niente', () => {
  const game = join(folder, 'gioco');
  cpSync(join(root, 'examples/tetti-al-tramonto'), game, { recursive: true, filter: (path) => !/dist|music|evidence\.jsonl$/.test(path) });
  const evidence = gather(game, [], 12);
  assert.equal(appendEvidence(game, evidence), evidence.length);
  assert.equal(appendEvidence(game, evidence), 0);
  assert.ok(!gather(game, [], 12, knownEvidence(game)).some(({ instrument }) => instrument === 'ripetibile'), 'ciò che si sa già non si rigioca da capo');
  const state = Object.fromEntries(readings(openProject(game)).map((reading) => [reading.id, reading.state]));
  assert.deepEqual(state, { 'simulato-dove': 'in prova', 'voto-ordine': 'in prova', 'modello-ordine': 'in prova', 'che-cosa': 'in prova', perche: 'in prova', ripetibile: 'convalidato' });
});

test('il giocatore con limiti umani è giudicato solo da partite che non ha usato per imparare', () => {
  const game = join(root, 'examples/tetti-al-tramonto');
  const archive = join(game, 'playtests/archivio_2026-12-31.jsonl');
  const where = (file: string) => gather(game, [file], 2).filter(({ instrument }) => instrument === 'simulato-dove');
  assert.deepEqual(where(archive), [], 'con queste sette è stato tarato');
  const fresh = join(folder, 'nuova.jsonl');
  const [first] = readFileSync(archive, 'utf8').split('\n');
  const old = (JSON.parse(first!) as { data: { record: { record_id: string } } }).data.record.record_id;
  writeFileSync(fresh, first!.replaceAll(old, `${old}n`));
  const [judged, ...rest] = where(fresh);
  assert.deepEqual([judged!.source, judged!.version, rest.length], [`${old}n`, 2, 0]);
  assert.ok(Object.values((judged as unknown as { places: Record<string, number> }).places).every((share) => share > 0), 'nessuno può dire «mai»');
});

test('una partenza della gara dà un numero, e i semi riservati alle persone si saltano', () => {
  const start = (seed: number) => spawnSync(process.execPath, ['--disable-warning=ExperimentalWarning', join(root, 'adapters/levels/start.ts'), join(root, 'examples/demo_game'), '--seed', String(seed), '--options', '{"regression_tolerance":0.1}', '--iterations', '2'], { encoding: 'utf8' });
  const { status, stdout, stderr } = start(5);
  assert.equal(status, 0, stderr);
  assert.ok(Number(stdout.trim()) > 0 && Number(stdout.trim()) <= 1, stdout);
  assert.equal(start(901).status, 4);
});
