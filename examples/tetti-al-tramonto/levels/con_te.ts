/**
 * La versione nata dalle prove con una persona: quella preferita alla cieca, con il primo salto di
 * spigolo accorciato (lezione 003). Uso: `node examples/tetti-al-tramonto/levels/con_te.ts`.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import type { GameConcept, Level } from '@dreamforge/engine-web';
import { compile, decompile } from '../../../agent-runtime/src/blueprint.ts';
import { measureVersion, type Version } from '../../../agent-runtime/src/version.ts';

const read = (file: string) => JSON.parse(readFileSync(new URL(file, import.meta.url), 'utf8'));
const concept = read('../concept.json') as GameConcept;
const { levels } = read('trial.json') as { levels: { label: string; level: Level }[] };
const { order } = read('../playtests/pilot_002.json') as { order: Record<string, string> };
const { answers } = read('../playtests/pilot_002_result.json') as { answers: { best: string } };
if (order[answers.best] !== 'obstacles') throw new Error('la preferita non è quella con più ostacoli');

const { seed, steps } = decompile(levels.find(({ label }) => label === answers.best)!.level);
/** Dal tetto 3 al tetto 4: a 2,5 m perdona 14 gradi di mira invece di 8. */
const FIRST_CORNER = 3;
const level = compile({ seed, steps: steps.map((step, index) => (index === FIRST_CORNER ? { ...step, gap: 2.5 } : step)) }, concept, 'level_con_te');
const automatic = (read('versions.json') as Version[]).filter(({ label }) => label !== 'Con te').map((version) => (version.label === 'Ultima' ? { ...version, label: 'Da sola' } : version));
const versions = [...automatic, measureVersion('Con te', automatic.at(-1)!.iteration + 1, level, concept)];
writeFileSync(new URL('versions.json', import.meta.url), `${JSON.stringify(versions)}\n`);
console.log(versions.map(({ label, total, duration_s, tour }) => `${label}: voto ${Math.round(total * 100)}, ${duration_s.toFixed(1)} s, con le monete ${tour.duration_s.toFixed(1)} s`).join('\n'));
