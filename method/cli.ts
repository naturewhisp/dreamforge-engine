/**
 * Autodiagnosi del metodo (ADR-033): di quali strumenti ci si può fidare oggi, e che cosa conviene fare adesso.
 * Uso: `npm run method -- [cartella del gioco] [archivio delle partite]...`
 */
import { existsSync, readFileSync } from 'node:fs';
import { readPlays } from '../tools/play_files.ts';
import { DECISIVE } from './evidence.ts';
import { diagnose, type Reading } from './instruments.ts';
import { challengers, startsOf } from './race.ts';
import { PATIENCE, raceState, STAKE } from './race_state.ts';

const [game = 'examples/tetti-al-tramonto', ...archives] = process.argv.slice(2);
if (!existsSync(`${game}/playtests/register.json`)) { console.error(`manca ${game}/playtests/register.json`); process.exit(2); }
const plays = archives.flatMap((file) => readPlays(readFileSync(file, 'utf8')).records);

const MARK: Record<Reading['state'], string> = { convalidato: 'FIDARSI    ', 'in prova': 'IN PROVA   ', smentito: 'NON FIDARSI', peggiorato: 'PEGGIORATO ' };
const odds = ({ capital, rival }: Reading): string => {
  const [best, side] = capital >= rival ? [capital, 'a favore'] : [rival, 'contro'];
  return `${best >= 1000 ? 'oltre 1000' : best.toFixed(best < 10 ? 1 : 0).replace('.', ',')} a 1 ${side}`;
};
const readings = diagnose(game, { plays });
const count = (value: number, [one, many]: Reading['unit']): string => `${value} ${value === 1 ? one : many}`;
console.log(`Strumenti del metodo. Per decidere serve ${DECISIVE} a 1 contro la risposta banale.\n`);
for (const reading of readings) {
  const { state, name, against, data, unit, left, then } = reading;
  console.log(`${MARK[state]} ${name}`);
  console.log(`            ${count(data, unit)}${reading.id === 'partite-ripetibili' ? '' : `, ${odds(reading)} rispetto a «${against}»`}${left ? `; per decidere, circa ${count(left, unit)} in più` : ''}`);
  console.log(`            ${then}`);
}
console.log(`\nManopole in gara. Per cambiare basta ${STAKE} a 1: si può tornare indietro.\n`);
for (const { id, name } of challengers()) {
  const { state, starts, gain, capital, rival } = raceState(startsOf(id));
  console.log(`${state.toUpperCase()}: ${name}`);
  console.log(`            ${starts} partenze su ${PATIENCE} al massimo, ${gain >= 0 ? '+' : ''}${(gain * 100).toFixed(1).replace('.', ',')} punti in media, ${Math.max(capital, rival).toFixed(1).replace('.', ',')} a 1 ${capital >= rival ? 'a favore' : 'contro'}`);
}

/** Prima ciò che è rotto, poi ciò che si decide con meno dati. */
const urgent = readings.filter(({ state }) => state === 'smentito' || state === 'peggiorato');
const near = readings.filter(({ left }) => left !== null).sort((a, b) => a.left! - b.left!);
console.log('\nChe cosa conviene fare adesso');
for (const { name, then } of urgent) console.log(`- ${name}: no. ${then}`);
if (near[0]) console.log(`- La risposta più vicina: «${near[0].name}», con circa ${count(near[0].left!, near[0].unit)} in più.`);
if (challengers().some(({ id }) => raceState(startsOf(id)).state === 'in corso')) console.log('- C’è una gara aperta: `npm run race` aggiunge partenze, anche di notte.');
