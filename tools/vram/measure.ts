/**
 * Misura la memoria della GPU per un intervallo di tempo, su Windows con scheda NVIDIA.
 * Uso: `npm run vram -- --label riposo --seconds 60`.
 *
 * `nvidia-smi` dà il totale della scheda: con il driver WDDM la memoria per processo non è
 * disponibile. La memoria condivisa viene dai contatori di Windows, letti tramite CIM perché
 * i nomi di `Get-Counter` cambiano con la lingua del sistema.
 */
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { release, totalmem } from 'node:os';
import { setTimeout as sleep } from 'node:timers/promises';
import { parseArgs } from 'node:util';

export interface Gpu { name: string; driver: string; total_mb: number; used_mb: number }
export interface Sample { at_ms: number; dedicated_mb: number; shared_mb: number | null }
export interface Range { min: number; median: number; max: number }

const SMI_ARGS = ['--query-gpu=name,driver_version,memory.total,memory.used', '--format=csv,noheader,nounits', '--id=0'];
const COUNTERS = 'Get-CimInstance Win32_PerfFormattedData_GPUPerformanceCounters_GPUAdapterMemory | Select-Object Name,SharedUsage | ConvertTo-Json -Compress';

export function parseNvidiaSmi(output: string): Gpu {
  const [name, driver, total, used] = output.trim().split(/\s*,\s*/);
  const [total_mb, used_mb] = [Number(total), Number(used)];
  if (!name || !driver || !Number.isFinite(total_mb) || !Number.isFinite(used_mb)) throw new Error(`uscita di nvidia-smi non riconosciuta: ${output.trim()}`);
  return { name, driver, total_mb, used_mb };
}

/** Somma in MB della memoria condivisa. `null` se i contatori non rispondono. */
export function parseCounters(output: string): number | null {
  if (!output.trim()) return null;
  const adapters: { SharedUsage: number | string }[] = [JSON.parse(output)].flat();
  if (adapters.length === 0) return null;
  return adapters.reduce((sum, { SharedUsage }) => sum + Number(SharedUsage), 0) / 2 ** 20;
}

export function summarize(samples: Sample[]): { dedicated_mb: Range; shared_mb: Range | null } {
  const range = (values: number[]): Range => {
    const sorted = [...values].sort((a, b) => a - b);
    return { min: sorted[0]!, median: sorted[Math.floor(sorted.length / 2)]!, max: sorted.at(-1)! };
  };
  const shared = samples.map(({ shared_mb }) => shared_mb).filter((value) => value !== null);
  return { dedicated_mb: range(samples.map(({ dedicated_mb }) => dedicated_mb)), shared_mb: shared.length > 0 ? range(shared) : null };
}

function readGpu(): Gpu {
  const run = spawnSync('nvidia-smi', SMI_ARGS, { encoding: 'utf8' });
  if (run.error) throw new Error('nvidia-smi non trovato: serve una scheda NVIDIA con i driver installati');
  if (run.status !== 0) throw new Error(`nvidia-smi ha dato errore: ${(run.stderr || run.stdout).trim()}`);
  return parseNvidiaSmi(run.stdout);
}

function readShared(): number | null {
  if (process.platform !== 'win32') return null;
  const run = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', COUNTERS], { encoding: 'utf8' });
  return run.status === 0 ? parseCounters(run.stdout) : null;
}

async function main(): Promise<void> {
  const { values } = parseArgs({ options: { label: { type: 'string' }, seconds: { type: 'string', default: '60' }, interval: { type: 'string', default: '2' } } });
  const [seconds, interval] = [Number(values.seconds), Number(values.interval)];
  if (!values.label || !/^[a-z0-9_-]+$/.test(values.label)) throw new Error('indica un nome con --label, per esempio --label riposo');
  if (!(seconds > 0 && interval > 0)) throw new Error('--seconds e --interval devono essere numeri maggiori di zero');

  const gpu = readGpu();
  console.log(`${gpu.name}, ${gpu.total_mb} MB. Misuro per ${seconds} secondi: non toccare il computer.`);
  const started = Date.now();
  const samples: Sample[] = [];
  do {
    samples.push({ at_ms: Date.now() - started, dedicated_mb: readGpu().used_mb, shared_mb: readShared() });
    await sleep(interval * 1000);
  } while (Date.now() - started < seconds * 1000);

  const summary = summarize(samples);
  const file = new URL(`../../benchmarks/vram/${values.label}.json`, import.meta.url);
  const system = { platform: process.platform, release: release(), ram_mb: Math.round(totalmem() / 2 ** 20) };
  writeFileSync(file, `${JSON.stringify({ label: values.label, measured_at: new Date(started).toISOString(), gpu: { name: gpu.name, driver: gpu.driver, total_mb: gpu.total_mb }, system, summary, samples }, null, 2)}\n`);
  console.log(`Memoria dedicata: mediana ${summary.dedicated_mb.median} MB, massimo ${summary.dedicated_mb.max} MB`);
  console.log(summary.shared_mb ? `Memoria condivisa: mediana ${Math.round(summary.shared_mb.median)} MB, massimo ${Math.round(summary.shared_mb.max)} MB` : 'Memoria condivisa: contatori di Windows non disponibili');
  console.log(`Salvato in benchmarks/vram/${values.label}.json`);
}

if (process.argv[1]?.endsWith('measure.ts')) {
  main().catch((error: Error) => {
    console.error(error.message);
    process.exitCode = 2;
  });
}
