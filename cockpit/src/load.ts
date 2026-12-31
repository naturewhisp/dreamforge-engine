/**
 * Quanto il computer serve ad altri: non quanto è occupato, perché a occuparlo può essere lo studio stesso.
 *
 * Il processore si legge dappertutto. La scheda grafica su Windows, di qualunque marca, e su Linux se è NVIDIA; dove non si
 * legge vale `null`, e si decide con il processore.
 */
import { execFile } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { cpus } from 'node:os';
import { promisify } from 'node:util';

export interface Process { pid: number; parent: number; /** Millisecondi di processore usati da quando è nato. */ cpu: number }
/** Quanto usa un motore della scheda grafica ogni processo, da 0 a 1. */
export interface GpuUse { pid: number; engine: string; use: number }
export interface Sample { busy: number; total: number; procs: Process[]; gpu: GpuUse[] | null }
/** Quota usata dagli altri programmi, da 0 a 1. */
export interface Load { cpu: number; gpu: number | null }

const run = promisify(execFile);
const share = (value: number) => Math.round(Math.max(0, Math.min(1, value)) * 100) / 100;

function family(procs: Process[], root: number): Set<number> {
  const ours = new Set([root]);
  // Un figlio può comparire prima del padre: si ripassa finché non se ne trovano altri.
  for (let size = 0; size !== ours.size;) {
    size = ours.size;
    for (const { pid, parent } of procs) if (ours.has(parent)) ours.add(pid);
  }
  return ours;
}

/** Il tempo di processore dello studio tra due misure. Chi è nato in mezzo conta per intero. */
function spent(before: Sample, after: Sample, ours: Set<number>): number {
  const was = new Map(before.procs.map(({ pid, cpu }) => [pid, cpu]));
  return after.procs.filter(({ pid }) => ours.has(pid)).reduce((sum, { pid, cpu }) => sum + Math.max(0, cpu - (was.get(pid) ?? 0)), 0);
}

export function others(before: Sample, after: Sample, root: number): Load {
  const ours = family(after.procs, root);
  const total = after.total - before.total;
  const cpu = total > 0 ? (after.busy - before.busy - spent(before, after, ours)) / total : 0;
  if (!after.gpu) return { cpu: share(cpu), gpu: null };
  const engines = new Map<string, number>();
  for (const { pid, engine, use } of after.gpu) if (!ours.has(pid)) engines.set(engine, (engines.get(engine) ?? 0) + use);
  return { cpu: share(cpu), gpu: share(Math.max(0, ...engines.values())) };
}

/** Le righe di Windows si chiamano `pid_50_luid_…_eng_3_engtype_VideoDecode`. */
export const gpuFromWindows = (rows: { Name: string; UtilizationPercentage: number }[]): GpuUse[] =>
  rows.flatMap(({ Name, UtilizationPercentage }) => { const found = /^pid_(\d+)_(.+)$/.exec(Name); return found ? [{ pid: Number(found[1]), engine: found[2]!, use: UtilizationPercentage / 100 }] : []; });
/** L'uscita di `nvidia-smi pmon -c 1 -s u`: scheda, processo, tipo, uso. */
export const gpuFromPmon = (text: string): GpuUse[] =>
  text.split('\n').filter((line) => /^\s*\d/.test(line)).map((line) => line.trim().split(/\s+/)).flatMap(([card, pid, , use]) => (Number(pid) > 0 ? [{ pid: Number(pid), engine: card!, use: (Number(use) || 0) / 100 }] : []));

/** `clock ticks` di Linux: 100 al secondo su ogni sistema in uso. */
const TICK_MS = 10;
function linuxProcesses(): Process[] {
  return readdirSync('/proc').filter((name) => /^\d+$/.test(name)).flatMap((name): Process[] => {
    try {
      const text = readFileSync(`/proc/${name}/stat`, 'utf8');
      // Il nome del programma può contenere spazi e parentesi: si conta dopo l'ultima chiusa.
      const fields = text.slice(text.lastIndexOf(')') + 2).split(' ');
      return [{ pid: Number(name), parent: Number(fields[1]), cpu: (Number(fields[11]) + Number(fields[12])) * TICK_MS }];
    } catch {
      return []; // È finito mentre lo si leggeva.
    }
  });
}
const macProcesses = async (): Promise<Process[]> => (await run('ps', ['-A', '-o', 'pid=,ppid=,time='])).stdout.trim().split('\n').map((line) => {
  const [pid, parent, time] = line.trim().split(/\s+/) as [string, string, string];
  return { pid: Number(pid), parent: Number(parent), cpu: time.replace(',', '.').split(/[-:]/).reduce((sum, part) => sum * 60 + Number(part), 0) * 1000 };
});
/** Le classi CIM hanno lo stesso nome in ogni lingua di Windows, i contatori no. */
const WINDOWS = `$ErrorActionPreference='SilentlyContinue';
$p=@(Get-CimInstance Win32_Process -Property ProcessId,ParentProcessId,KernelModeTime,UserModeTime | ForEach-Object { ,@($_.ProcessId,$_.ParentProcessId,[math]::Round(($_.KernelModeTime+$_.UserModeTime)/10000)) });
$g=@(Get-CimInstance Win32_PerfFormattedData_GPUPerformanceCounters_GPUEngine -Property Name,UtilizationPercentage | Select-Object Name,UtilizationPercentage);
ConvertTo-Json -Compress -Depth 4 @{p=$p;g=$g}`;

async function takeSample(): Promise<Sample> {
  let procs: Process[] = [];
  let gpu: GpuUse[] | null = null;
  if (process.platform === 'win32') {
    const { stdout } = await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', WINDOWS], { windowsHide: true, maxBuffer: 2 ** 25 });
    const { p, g } = JSON.parse(stdout) as { p: [number, number, number][]; g: { Name: string; UtilizationPercentage: number }[] };
    procs = p.map(([pid, parent, cpu]) => ({ pid, parent, cpu }));
    gpu = g.length > 0 ? gpuFromWindows(g) : null;
  } else if (process.platform === 'linux') {
    procs = linuxProcesses();
    if (existsSync('/proc/driver/nvidia/version')) gpu = await run('nvidia-smi', ['pmon', '-c', '1', '-s', 'u']).then(({ stdout }) => gpuFromPmon(stdout), () => null);
  } else {
    procs = await macProcesses();
  }
  const times = cpus().map(({ times: { user, nice, sys, idle, irq } }) => ({ busy: user + nice + sys + irq, idle }));
  const busy = times.reduce((sum, one) => sum + one.busy, 0);
  return { busy, total: busy + times.reduce((sum, { idle }) => sum + idle, 0), procs, gpu };
}

/** Sotto questo tempo tra due misure il conto è troppo grossolano. */
const APART_MS = 2000;

export class LoadMeter {
  /** Nuclei occupati dallo studio nell'ultima misura. */
  own: number | null = null;
  private readonly root: number;
  private last: { at: number; sample: Sample } | null = null;

  constructor(root = process.pid) {
    this.root = root;
  }

  /** Il carico degli altri dall'ultima lettura a adesso; la prima volta si aspetta un momento. `null` se non si riesce a leggere. */
  async read(): Promise<Load | null> {
    try {
      this.last ??= { at: Date.now(), sample: await takeSample() };
      const left = this.last.at + APART_MS - Date.now();
      if (left > 0) await new Promise((done) => { setTimeout(done, left); });
      const { at, sample: before } = this.last;
      const now = { at: Date.now(), sample: await takeSample() };
      this.last = now;
      this.own = spent(before, now.sample, family(now.sample.procs, this.root)) / (now.at - at);
      return others(before, now.sample, this.root);
    } catch {
      return null;
    }
  }
}

/** Valori iniziali. Tra occupato e libero c'è una zona di mezzo, così non ci si ferma e si riparte di continuo. */
export const LIMITS = { busy: { cpu: 0.5, gpu: 0.3 }, free: { cpu: 0.25, gpu: 0.15 }, /** Letture di fila per cedere e per riprendere. */ yield_after: 3, resume_after: 4 };

/** Quante cose fare insieme. Senza una lettura si suppone che metà del computer serva ad altri. */
export function handsFor(pace: 'cede' | 'libero' | 'massimo', load: Load | null, cores = cpus().length): number {
  return pace === 'massimo' ? cores : Math.max(1, Math.floor((cores * (1 - (load?.cpu ?? 0.5))) / 2));
}

/** Le buone maniere: quando lasciare il computer a chi lo usa, e quando riprendere. */
export class Manners {
  private busy = 0;
  private free = 0;
  private waiting = false;
  private insisting = false;

  hear({ cpu, gpu }: Load): 'cedi' | 'riprendi' | null {
    const is = (limit: { cpu: number; gpu: number }) => cpu >= limit.cpu || (gpu ?? 0) >= limit.gpu;
    this.busy = is(LIMITS.busy) ? this.busy + 1 : 0;
    this.free = is(LIMITS.free) ? 0 : this.free + 1;
    if (this.free >= LIMITS.resume_after) {
      this.insisting = false;
      if (this.waiting) { this.waiting = false; return 'riprendi'; }
    }
    if (!this.waiting && !this.insisting && this.busy >= LIMITS.yield_after) { this.waiting = true; return 'cedi'; }
    return null;
  }

  /** La persona vuole che si lavori lo stesso: vale finché il computer non si libera. */
  insist(): void {
    [this.insisting, this.waiting] = [true, false];
  }
}
