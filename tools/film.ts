/**
 * Filma la partita del giocatore simulato, o quella di una persona, con la grafica vera del gioco.
 * Uso: `npm run film -- <livello.json | versions.json> --out <cartella> [--play <partita.json>] [--video]`.
 * Di un file con più versioni prende l'ultima, o quella indicata con `--version 1`. Serve Chrome o Edge.
 */
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { checkLevel, fullTour, levelHash, type Input, type Level, type PlayRecord } from '@dreamforge/engine-web';
import { filmPlay } from '@dreamforge/engine-web/render';

const { values, positionals } = parseArgs({ allowPositionals: true, options: { out: { type: 'string' }, play: { type: 'string' }, version: { type: 'string' }, video: { type: 'boolean', default: false } } });
const fail = (message: string): never => {
  console.error(message);
  process.exit(2);
};
const [file] = positionals;
if (!file || !values.out) fail('servono: il file del livello e --out');
const read = (path: string) => JSON.parse(readFileSync(path, 'utf8'));
const content = read(file!);
const picked = Array.isArray(content) ? content.at(values.version ? Number(values.version) - 1 : -1)?.level : content;
if (!picked) fail(`la versione ${values.version} non c'è: il file ne contiene ${content.length}`);
const errors = checkLevel(picked);
if (errors.length > 0) fail(errors.map(({ path, message }) => `${path || '/'}: ${message}`).join('\n'));
const level = picked as Level;

let tape: Input[];
if (values.play) {
  const record: PlayRecord = read(values.play);
  if (record.level_hash !== levelHash(level)) fail('la partita è stata giocata su un altro livello');
  tape = record.inputs.flatMap(([x, z, jump, ticks]) => Array.from({ length: ticks }, () => ({ x, z, jump: jump === 1 })));
} else {
  tape = fullTour(level)?.tape ?? fail('il giocatore simulato non riesce a finire questo livello');
}
const started = performance.now();
const { frames, duration_s, outcome, video } = await filmPlay({ level, tape, directory: values.out!, video: values.video, ...(values.play ? { player: 'Partita di una persona' } : {}) });
console.log(`${duration_s.toFixed(1)} s di partita in ${values.out}: ${frames.length} fotogrammi e audio${video ? `, filmato ${video}` : ''}, in ${Math.round((performance.now() - started) / 1000)} s`);
console.log(`Esito: ${outcome.status === 'completed' ? 'finita' : 'non finita'}, ${outcome.collected.length} monete su ${level.rules.collectible_ids.length}, ${outcome.deaths} cadute`);
if (values.video && !video) console.log('Il filmato intero non è stato salvato: manca ffmpeg.');
