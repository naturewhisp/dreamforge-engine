import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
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
  for (const project of projects) for (const { id, data } of readings(openProject(join(root, project)))) assert.ok(data > 0, `${project}, ${id}: nessuna prova`);
});

test('le regole di ogni progetto rispettano lo standard, esempi misurati compresi', () => {
  for (const project of JSON.parse(readFileSync(join(root, 'method.projects.json'), 'utf8')) as string[]) {
    const { status, stdout, stderr } = spawnSync(process.execPath, ['--disable-warning=ExperimentalWarning', 'method/rules_cli.ts', project], { cwd: root, encoding: 'utf8' });
    assert.equal(status, 0, `${project}\n${stdout}${stderr}`);
  }
});

test('dalle partite vere: il giocatore simulato è smentito, il resto è in prova, e raccogliere due volte non cambia niente', () => {
  const game = join(folder, 'gioco');
  cpSync(join(root, 'examples/tetti-al-tramonto'), game, { recursive: true, filter: (path) => !/dist|music|evidence\.jsonl$/.test(path) });
  const evidence = gather(game, [], 12);
  assert.equal(appendEvidence(game, evidence), evidence.length);
  assert.equal(appendEvidence(game, evidence), 0);
  assert.ok(evidence.some(({ instrument }) => instrument === 'simulato-dove'));
  assert.ok(!gather(game, [], 12, knownEvidence(game)).some(({ instrument }) => instrument === 'simulato-dove' || instrument === 'ripetibile'), 'ciò che si sa già non si simula da capo');
  const state = Object.fromEntries(readings(openProject(game)).map((reading) => [reading.id, reading.state]));
  assert.deepEqual(state, { 'simulato-dove': 'smentito', 'voto-ordine': 'in prova', 'modello-ordine': 'in prova', 'che-cosa': 'in prova', perche: 'in prova', ripetibile: 'convalidato' });
});

test('una partenza della gara dà un numero, e i semi riservati alle persone si saltano', () => {
  const start = (seed: number) => spawnSync(process.execPath, ['--disable-warning=ExperimentalWarning', join(root, 'adapters/levels/start.ts'), join(root, 'examples/demo_game'), '--seed', String(seed), '--options', '{"regression_tolerance":0.1}', '--iterations', '2'], { encoding: 'utf8' });
  const { status, stdout, stderr } = start(5);
  assert.equal(status, 0, stderr);
  assert.ok(Number(stdout.trim()) > 0 && Number(stdout.trim()) <= 1, stdout);
  assert.equal(start(901).status, 4);
});
