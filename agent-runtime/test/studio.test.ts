import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { concept, mandate } from './kernel_helpers.ts';

const folder = mkdtempSync(join(tmpdir(), 'studio-'));
// Su Windows il file di un processo appena ucciso può restare occupato per un attimo.
after(() => rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }));
const studio = fileURLToPath(new URL('../src/studio.ts', import.meta.url));
writeFileSync(join(folder, 'concept.json'), JSON.stringify(concept));
writeFileSync(join(folder, 'mandate.json'), JSON.stringify(mandate({ max_tasks: 3, max_attempts_per_task: 3 })));
const command = (out: string, ...more: string[]) => ['--disable-warning=ExperimentalWarning', studio, '--concept', join(folder, 'concept.json'), '--mandate', join(folder, 'mandate.json'), '--trials', '4', '--no-images', '--out', join(folder, out), ...more];

test('ucciso a metà e rilanciato, lo studio consegna lo stesso livello', async () => {
  const whole = spawnSync(process.execPath, command('whole'), { encoding: 'utf8' });
  assert.equal(whole.status, 0, whole.stderr);

  const child = spawn(process.execPath, command('killed'), { stdio: ['ignore', 'ignore', 'pipe'] });
  let complaint = '';
  child.stderr.on('data', (text) => { complaint += text; });
  const closed = new Promise((resolve) => child.on('exit', (_, signal) => resolve(signal)));
  // Si uccide appena il registro contiene qualche tentativo misurato, quindi nel pieno del lavoro.
  // Si guarda in sola lettura: aprire il registro per scrivere può bloccare il processo che si sta osservando.
  const log = join(folder, 'killed', 'studio.sqlite');
  for (let measured = 0, tries = 0; measured < 3; tries++) {
    assert.ok(tries < 600 && child.exitCode === null, `nessun tentativo misurato: ${complaint || 'tempo scaduto'}`);
    await new Promise((resolve) => setTimeout(resolve, 100));
    try {
      const db = new DatabaseSync(log, { readOnly: true });
      try {
        measured = Number(db.prepare("SELECT count(*) AS measured FROM events WHERE type = 'attempt_checked'").get()!.measured);
      } finally {
        db.close();
      }
    } catch { /* il file non c'è ancora o è occupato */ }
  }
  child.kill('SIGKILL');
  await closed;

  const resumed = spawnSync(process.execPath, command('killed'), { encoding: 'utf8' });
  assert.equal(resumed.status, 0, resumed.stderr);
  assert.match(resumed.stdout, /K8_resume/);
  const read = (out: string) => readFileSync(join(folder, out, 'level.json'), 'utf8');
  assert.equal(read('killed'), read('whole'));

  const again = spawnSync(process.execPath, command('killed', '--replay', '--measure'), { encoding: 'utf8' });
  assert.equal(again.status, 0, again.stdout + again.stderr);
  assert.match(again.stdout, / 0 differenze/);
});
