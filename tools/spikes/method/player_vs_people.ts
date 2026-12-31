/**
 * Il giocatore con limiti umani contro le persone: le quattro prove della ricerca di Cymatica, sul nostro gioco.
 * Uso: `node tools/spikes/method/player_vs_people.ts [partite simulate per caso]`. Numeri e conclusioni: docs/ricerche/006.
 */
import { readFileSync } from 'node:fs';
import { GameSimulation, levelHash, playtest, PROFILES, type Level } from '@dreamforge/engine-web';
import { crossings } from '../../../adapters/levels/margin.ts';
import { readPlays } from '../../play_files.ts';
import { playMany, profileOf, summary, type Alone } from '../../play_alone.ts';

const GAME = 'examples/tetti-al-tramonto';
const N = Number(process.argv[2] ?? 60);
const versions = JSON.parse(readFileSync(`${GAME}/levels/versions.json`, 'utf8')) as { label: string; level: Level }[];
const own = profileOf(GAME, 'gioco');
const seeds = Array.from({ length: N }, (_, index) => 2001 + index);
const show = (value: number, digits = 2) => value.toFixed(digits);
const line = (name: string, plays: Alone[]) => { const s = summary(plays); console.log(`  ${name.padEnd(14)} finite ${s.completed}/${s.plays}  ${show(s.seconds, 0)} s  cadute ${show(s.falls)}  fermo ${show(s.idle * 100, 0)}%  margine ${show(s.margin)}`); return s; };
const spread = (values: number[]) => { const m = values.reduce((a, b) => a + b, 0) / values.length; return [m, Math.sqrt(values.reduce((a, b) => a + (b - m) ** 2, 0) / (values.length - 1) / values.length)] as const; };

console.log('P1 e P2: chi ha meno limiti cade meno?');
const last = versions.at(-1)!.level;
for (const [name, profile] of Object.entries(PROFILES)) line(name, await playMany(seeds.slice(0, Math.ceil(N / 3)).map((seed) => ({ level: last, profile, seed }))));

console.log('P3: un livello reso più facile apposta costa meno cadute?');
const easier = structuredClone(last);
easier.rules.hazard_ids = [];
easier.scene.entities = easier.scene.entities.filter(({ semantic_class }) => semantic_class !== 'hazard');
line('com’è', await playMany(seeds.map((seed) => ({ level: last, profile: own, seed }))));
line('senza spuntoni', await playMany(seeds.map((seed) => ({ level: easier, profile: own, seed }))));

console.log('P4: assomiglia alle persone, e sa dove si cade?');
const { records } = readPlays(readFileSync(`${GAME}/playtests/archivio_2026-12-31.jsonl`, 'utf8'));
/** Ogni strumento scommette contro «si cade ugualmente dappertutto»: sopra 1 fa meglio, sotto fa peggio. */
const capital = { 'con limiti umani': 1, 'quello di oggi': 1 };
for (const { label, level } of versions) {
  const real = records.filter((record) => record.level_hash === levelHash(level));
  if (real.length === 0) continue;
  const falls: string[] = [];
  const ticks: number[] = [];
  const margins: number[] = [];
  for (const record of real) {
    const sim = new GameSimulation(level);
    let ground = '';
    for (const [x, z, jump, count] of record.inputs) for (let tick = 0; tick < count; tick++) {
      ground = sim.state.ground ?? ground;
      sim.step({ x, z, jump: jump === 1 });
      if (sim.events.includes('death')) falls.push(ground);
    }
    ticks.push(sim.state.tick / 60);
    margins.push(...crossings(level, record).map(({ margin }) => margin));
    sim.dispose();
  }
  const s = line(label, await playMany(seeds.map((seed) => ({ level, profile: own, seed }))));
  console.log(`  ${'persona'.padEnd(14)} partite ${real.length}  ${show(spread(ticks)[0], 0)} s  cadute ${show(falls.length / real.length)}  margine ${show(spread(margins)[0])}  da: ${falls.join(', ')}`);
  const places = level.scene.entities.filter(({ semantic_class }) => semantic_class === 'platform').map(({ id }) => id);
  const report = playtest(level, { trials: 60 });
  const risk = new Map(report.edges.map(({ from, success_rate }) => [from, 1 - success_rate]));
  const share = (weight: (place: string) => number) => { const total = places.reduce((sum, place) => sum + weight(place), 0); return (place: string) => weight(place) / total; };
  // A ogni tetto si dà una caduta in più, sparsa: nessuno strumento può dire «mai» su un posto che non ha visto.
  const mine = share((place) => (s.where[place] ?? 0) + 1);
  const old = share((place) => (risk.get(place) ?? 0) + 0.02);
  for (const fall of falls) { capital['con limiti umani'] *= mine(fall) * places.length; capital['quello di oggi'] *= old(fall) * places.length; }
}
for (const [name, value] of Object.entries(capital)) console.log(`  dove si cade, ${name}: ${value >= 1 ? `${show(value, 1)} a 1 a favore` : `${show(1 / value, 1)} a 1 contro`}`);

console.log('Previsione per la prova della telecamera');
const views = await Promise.all([27, 36].map((degrees) => playMany(seeds.map((seed) => ({ level: last, profile: own, seed, tilt: degrees === 27 ? 0.475 : 0.63 })), 1)));
views.forEach((plays, index) => line(`${[27, 36][index]} gradi`, plays));
const pairs = seeds.flatMap((_, index) => { const [a, b] = views.map((plays) => plays[index]!.crossings); const same = a!.flatMap(({ row, margin }) => { const other = b!.find((one) => one.row === row); return other ? [other.margin - margin] : []; }); return same.length > 0 ? [same.reduce((x, y) => x + y, 0) / same.length] : []; });
const [difference, error] = spread(pairs);
console.log(`  36 contro 27, metri in più oltre gli spuntoni: ${show(difference)} ± ${show(error)}; per coppia di partite la dispersione è ${show(error * Math.sqrt(pairs.length))}; a favore di 36 nel ${show((100 * pairs.filter((value) => value > 0).length) / pairs.length, 0)}% delle coppie`);
