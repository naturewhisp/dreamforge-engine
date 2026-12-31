import { readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import {
  applyDelta, checkLevel, checkScene, playtest, SCHEMA_NAMES, showWay, stateHash, validateContract, verify,
  type CheckName, type CheckResult, type Level, type Scene, type SchemaName, type Target, type VerificationReport,
} from './index.ts';

const USAGE = `Uso:
  dreamforge verify <scena> [--base <scena>] [--target <controllo>:<oggetto>] [--visible <oggetto>] [--max-entities <n>] [--json]
  dreamforge apply <scena> <delta> [--out <file>]
  dreamforge hash <scena>
  dreamforge snapshot <scena o livello> --out <cartella>
  dreamforge validate <schema> <file>

Schemi: ${SCHEMA_NAMES.join(', ')}
Uscita: 0 riuscito, 1 scena o file respinto, 2 errore d'uso.`;

const CHECKS: CheckName[] = ['schema', 'bounds', 'class', 'support', 'penetration', 'scale', 'visibility'];

class UsageError extends Error {}

function readJson(path: string | undefined): unknown {
  if (!path) throw new UsageError(USAGE);
  let text: string;
  try {
    text = readFileSync(path, 'utf8');
  } catch {
    throw new UsageError(`file non leggibile: ${path}`);
  }
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new UsageError(`${path} non è JSON valido: ${(error as Error).message}`);
  }
}

function readScene(path: string | undefined): Scene {
  const value = readJson(path);
  const errors = checkScene(value);
  if (errors.length > 0) throw new UsageError(`${path} non è una scena valida:\n${errors.map((error) => `  ${error.path || '/'}: ${error.message}`).join('\n')}`);
  return value as Scene;
}

function readTarget(text: string): Target {
  const [check, entity_id, ...rest] = text.split(':');
  if (!CHECKS.includes(check as CheckName) || !entity_id || rest.length > 0) throw new UsageError(`--target va scritto come support:chair_01, non "${text}"`);
  return { check: check as CheckName, entity_id };
}

function describe(check: CheckResult): string {
  const measured = check.measured === null ? '' : ` ${check.measured}${check.unit === 'm' ? ' m' : ''}`;
  const limit = check.tolerance !== undefined ? ` (tolleranza ${check.tolerance})` : check.allowed ? ` (ammesso da ${check.allowed.join(' a ')})` : '';
  const detail = check.detail ? `: ${check.detail}` : '';
  return `  ${check.check}.${check.quantity} [${check.origin}] ${check.entity_ids.join(', ')}${measured}${limit}${detail}`;
}

function print(report: VerificationReport): void {
  const count = (status: string) => report.checks.filter((check) => check.status === status).length;
  console.log(`${report.result.toUpperCase()}  ${report.state_hash ?? 'scena non valida'}`);
  console.log(`${count('pass')} controlli superati, ${count('fail')} falliti, ${count('not_applicable')} non applicabili`);
  for (const check of report.checks) if (check.status === 'fail') console.log(describe(check));
}

/** Disegna le viste di una scena o di un livello. Il renderer si carica solo qui: serve un browser. */
async function snapshot(value: unknown, out: string): Promise<number> {
  const isLevel = typeof value === 'object' && value !== null && 'rules' in value;
  const errors = isLevel ? checkLevel(value) : checkScene(value);
  if (errors.length > 0) throw new UsageError(errors.map(({ path, message }) => `${path || '/'}: ${message}`).join('\n'));
  const { levelViews, SnapshotRenderer, standardViews } = await import('./render/index.ts');
  const scene = isLevel ? (value as Level).scene : (value as Scene);
  const cameras = isLevel ? levelViews(scene, playtest(value as Level, { trials: 0, show: showWay }).edges) : standardViews(scene);
  const renderer = new SnapshotRenderer();
  try {
    const { views, renderer: { adapter } } = await renderer.snapshot({ scene, cameras, directory: out, snapshotId: 'snap_cli' });
    console.log(`${views.length} viste in ${out}: ${views.map(({ camera_id }) => camera_id).join(', ')}\nDisegnate con ${adapter}`);
  } finally {
    await renderer.close();
  }
  return 0;
}

/** Restituisce il codice di uscita. */
async function main(args: string[]): Promise<number> {
  const { positionals: [command, first, second], values } = parseArgs({
    args, allowPositionals: true,
    options: { base: { type: 'string' }, target: { type: 'string', multiple: true, default: [] }, visible: { type: 'string', multiple: true, default: [] }, 'max-entities': { type: 'string' }, out: { type: 'string' }, json: { type: 'boolean', default: false } },
  });
  switch (command) {
    case 'verify': {
      const limit = values['max-entities'];
      if (limit !== undefined && !/^[1-9]\d*$/.test(limit)) throw new UsageError('--max-entities richiede un numero intero positivo');
      const report = verify(readJson(first) as Scene, {
        reportId: 'ver_cli', targets: values.target.map(readTarget), visible: values.visible.map((entity_id) => ({ entity_id })),
        ...(values.base ? { base: readScene(values.base) } : {}),
        ...(limit ? { maxEntities: Number(limit) } : {}),
      });
      if (values.json) console.log(JSON.stringify(report, null, 2));
      else print(report);
      return report.result === 'fail' ? 1 : 0;
    }
    case 'apply': {
      const result = applyDelta(readScene(first), readJson(second));
      if (!result.ok) {
        console.log(JSON.stringify(result.error, null, 2));
        return 1;
      }
      const text = `${JSON.stringify(result.scene, null, 2)}\n`;
      if (values.out) {
        writeFileSync(values.out, text);
        console.log(result.state_hash);
      } else process.stdout.write(text);
      return 0;
    }
    case 'snapshot':
      if (!values.out) throw new UsageError('indica --out');
      return snapshot(readJson(first), values.out);
    case 'hash':
      console.log(stateHash(readScene(first)));
      return 0;
    case 'validate': {
      if (!SCHEMA_NAMES.includes(first as SchemaName)) throw new UsageError(USAGE);
      const errors = first === 'scene' ? checkScene(readJson(second)) : validateContract(first as SchemaName, readJson(second));
      for (const error of errors) console.log(`${error.path || '/'}: ${error.message}`);
      if (errors.length === 0) console.log('valido');
      return errors.length === 0 ? 0 : 1;
    }
    default:
      throw new UsageError(USAGE);
  }
}

try {
  process.exitCode = await main(process.argv.slice(2));
} catch (error) {
  const known = error instanceof UsageError || (error as { code?: string }).code?.startsWith('ERR_PARSE_ARGS');
  if (!known) throw error;
  console.error((error as Error).message);
  process.exitCode = 2;
}
