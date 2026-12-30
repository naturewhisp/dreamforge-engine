/**
 * Prova E8, aggiunta dopo le altre: il giocatore simulato sa **dove** cadono le persone meglio della risposta banale,
 * cioè «si cade ugualmente dappertutto»? È lo stesso esame che l'ADR-024 chiede ai modelli, con cadute vere.
 * Uso: `node tools/spikes/method/simulated_player.ts <cartella del gioco>`.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { playtest, type Level } from '@dreamforge/engine-web';

const game = process.argv[2]!;
const read = (name: string) => JSON.parse(readFileSync(join(game, name), 'utf8'));
const versions = read('levels/versions.json') as { label: string; level: Level }[];
const trial = read('levels/trial.json').levels as { label: string; level: Level }[];
const level = (label: string) => [...versions, ...trial].find((one) => one.label === label)!.level;
/** Partite del responsabile: da quale tetto è caduto, e quante volte (`playtests/`). */
const PLAYS: { label: string; falls: Record<number, number> }[] = [
  { label: 'A', falls: { 3: 1, 5: 1, 11: 1 } }, { label: 'B', falls: { 3: 5 } }, { label: 'C', falls: { 3: 1, 5: 1 } },
  { label: 'Con te', falls: { 5: 1, 10: 2, 14: 2 } }, { label: 'Da sola', falls: { 3: 2 } },
];
const TRIALS = 200;
/** Ogni passaggio si ritenta finché riesce: `falls` insuccessi e un successo. */
const likelihood = (failure: number, falls: number): number => falls * Math.log(failure) + Math.log(1 - failure);

const failures = PLAYS.map(({ label }) => playtest(level(label), { seed: 31, trials: TRIALS }).edges.map(({ success_rate }) => ((1 - success_rate) * TRIALS + 0.5) / (TRIALS + 1)));
const total = PLAYS.reduce((sum, { falls }) => sum + Object.values(falls).reduce((a, b) => a + b, 0), 0);
const edges = failures.reduce((sum, list) => sum + list.length, 0);
const flat = total / (total + edges);
const sum = (rate: (play: number, edge: number) => number) => PLAYS.reduce((all, { falls }, play) => all + failures[play]!.reduce((part, _, edge) => part + likelihood(rate(play, edge), falls[edge] ?? 0), 0), 0);
/** Lo stesso simulatore, ma con la quantità di cadute corretta: resta da giudicare solo il **dove**. */
const scaled = (factor: number) => (play: number, edge: number) => { const odds = (failures[play]![edge]! / (1 - failures[play]![edge]!)) * factor; return odds / (1 + odds); };
const factors = Array.from({ length: 200 }, (_, i) => 0.02 * (i + 1));
const best = factors.reduce((top, factor) => (sum(scaled(factor)) > sum(scaled(top)) ? factor : top), 1);
PLAYS.forEach(({ label, falls }, play) => {
  const expected = failures[play]!.reduce((all, f) => all + f / (1 - f), 0);
  console.log(`${label.padEnd(8)} cadute previste ${expected.toFixed(1)}, vere ${Object.values(falls).reduce((a, b) => a + b, 0)}; ${Object.entries(falls).map(([edge, count]) => `tetto ${edge}: ${count} (il simulato sbaglia ${Math.round(failures[play]![Number(edge)]! * 100)} volte su 100)`).join(', ')}`);
});
console.log(`Verosimiglianza (più alta è meglio): simulato ${sum((p, e) => failures[p]![e]!).toFixed(1)}; simulato con la quantità corretta (×${best.toFixed(2)}) ${sum(scaled(best)).toFixed(1)}; «ugualmente dappertutto» ${sum(() => flat).toFixed(1)}`);
const top = PLAYS.map(({ falls }, play) => { const order = failures[play]!.map((f, edge) => [edge, f] as const).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([edge]) => edge); return Object.entries(falls).filter(([edge]) => order.includes(Number(edge))).reduce((a, [, count]) => a + count, 0); }).reduce((a, b) => a + b, 0);
console.log(`Cadute vere sui cinque passaggi che il simulato crede più difficili: ${top} su ${total}; tirando a caso ${(total * 5 / (edges / PLAYS.length)).toFixed(1)}`);
/** Cadute di fila nello stesso posto contano una volta sola: potrebbero essere un errore solo. E senza il tetto 3, dove si è insistito di più. */
const hits = (keep: (edge: number) => boolean) => PLAYS.reduce(([hit, all], { falls }, play) => {
  const order = failures[play]!.map((f, edge) => [edge, f] as const).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([edge]) => edge);
  const places = Object.keys(falls).map(Number).filter(keep);
  return [hit + places.filter((edge) => order.includes(edge)).length, all + places.length] as [number, number];
}, [0, 0] as [number, number]);
for (const [name, keep] of [['ogni posto una volta sola', () => true], ['e senza il tetto 3', (edge: number) => edge !== 3]] as const) {
  const [hit, all] = hits(keep);
  console.log(`${name}: ${hit} su ${all}; tirando a caso ${(all * 5 / (edges / PLAYS.length)).toFixed(1)}`);
}
