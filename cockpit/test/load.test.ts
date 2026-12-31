import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { test } from 'node:test';
import { LoadMeter, Manners, gpuFromPmon, gpuFromWindows, others, type Sample } from '../src/load.ts';

const sample = (busy: number, total: number, procs: [pid: number, parent: number, cpu: number][], gpu: Sample['gpu'] = null): Sample => ({ busy, total, procs: procs.map(([pid, parent, cpu]) => ({ pid, parent, cpu })), gpu });

test('il lavoro dello studio, nipoti compresi, non conta come PC occupato', () => {
  const before = sample(1000, 10_000, [[10, 1, 100], [11, 10, 200], [12, 11, 300], [50, 1, 400]]);
  const after = sample(5000, 20_000, [[10, 1, 100], [11, 10, 1200], [12, 11, 1300], [13, 12, 500], [50, 1, 1900]]);
  // 4000 ms di lavoro in tutto: 1000 + 1000 + 500 sono dello studio.
  assert.equal(others(before, after, 10).cpu, 0.15);
});

test('della scheda grafica conta il motore più occupato dagli altri programmi', () => {
  const rows = [{ Name: 'pid_10_luid_0x0_0xC0A3_phys_0_eng_0_engtype_3D', UtilizationPercentage: 60 }, { Name: 'pid_50_luid_0x0_0xC0A3_phys_0_eng_0_engtype_3D', UtilizationPercentage: 25 },
    { Name: 'pid_51_luid_0x0_0xC0A3_phys_0_eng_0_engtype_3D', UtilizationPercentage: 10 }, { Name: 'pid_50_luid_0x0_0xC0A3_phys_0_eng_3_engtype_VideoDecode', UtilizationPercentage: 20 }];
  const gpu = gpuFromWindows(rows);
  assert.equal(others(sample(0, 100, [[10, 1, 0]], gpu), sample(0, 200, [[10, 1, 0]], gpu), 10).gpu, 0.35);
  const pmon = gpuFromPmon('# gpu        pid  type    sm   mem   enc   dec   command\n# Idx          #   C/G     %     %     %     %   name\n    0         10     C    90    20     -     -   node\n    0         50     G    12     3     -     -   Xorg\n    0          -     -     -     -     -     -   -\n');
  assert.equal(others(sample(0, 100, [[10, 1, 0]], pmon), sample(0, 200, [[10, 1, 0]], pmon), 10).gpu, 0.12);
  assert.equal(others(sample(0, 100, []), sample(0, 200, []), 10).gpu, null, 'senza una scheda leggibile non si inventa');
});

test('un picco non ferma niente; se il PC serve davvero ci si ferma, e si riparte solo quando è libero da un po’', () => {
  const manners = new Manners();
  const hear = (cpu: number, gpu: number | null = 0) => manners.hear({ cpu, gpu });
  assert.deepEqual([hear(0.9), hear(0.1), hear(0.9), hear(0.9)], [null, null, null, null]);
  assert.equal(hear(0.9), 'cedi');
  assert.deepEqual([hear(0.4), hear(0.1), hear(0.1), hear(0.1)], [null, null, null, null], 'a metà strada non è libero');
  assert.equal(hear(0.1), 'riprendi');
  assert.deepEqual([hear(0.1, 0.8), hear(0.1, 0.8)], [null, null]);
  assert.equal(hear(0.1, 0.8), 'cedi', 'basta la scheda grafica: un gioco usa poco il processore');
});

test('se la persona dice di riprendere lo stesso, non ci si ferma finché il PC non si è liberato almeno una volta', () => {
  const manners = new Manners();
  const busy = () => manners.hear({ cpu: 0.9, gpu: null });
  busy(); busy(); assert.equal(busy(), 'cedi');
  manners.insist();
  for (let times = 0; times < 6; times++) assert.equal(busy(), null);
  for (let times = 0; times < 4; times++) manners.hear({ cpu: 0, gpu: null });
  busy(); busy(); assert.equal(busy(), 'cedi');
});

test('la misura vera: un nostro processo che lavora non è «gli altri»', { timeout: 60_000 }, async () => {
  const child = spawn(process.execPath, ['-e', 'console.log("via"); for (;;);'], { stdio: ['ignore', 'pipe', 'inherit'] });
  try {
    await once(child.stdout, 'data');
    const meter = new LoadMeter(process.pid);
    await meter.read();
    await new Promise((done) => { setTimeout(done, 3000); });
    const load = await meter.read();
    assert.ok(load, 'su questo sistema il carico si legge');
    assert.ok(load.cpu >= 0 && load.cpu <= 1);
    assert.ok(meter.own! > 0.5, `il nostro processo occupa circa un nucleo, misurato ${meter.own}`);
  } finally {
    child.kill('SIGKILL');
  }
});
