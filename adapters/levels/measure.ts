/**
 * Misura una versione del gioco per nome, con le misure che le regole possono limitare. Serve a controllare che un limite
 * distingua davvero (ADR-036). Uso: `node adapters/levels/measure.ts <cartella del gioco> <nome della versione>`.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { playtest, showWay, type Level } from '@dreamforge/engine-web';
import { levelMeasures } from '../../agent-runtime/src/project_rules.ts';

const [game = '.', name = ''] = process.argv.slice(2);
type Named = { label: string; level: Level };
const read = <T>(path: string): T | null => (existsSync(join(game, path)) ? (JSON.parse(readFileSync(join(game, path), 'utf8')) as T) : null);
const found = [...(read<Named[]>('levels/versions.json') ?? []), ...(read<{ levels: Named[] }>('levels/trial.json')?.levels ?? [])].find(({ label }) => label === name);
if (!found) process.exit(1);
console.log(JSON.stringify(levelMeasures(playtest(found.level, { seed: 99, trials: 40, show: showWay }))));
