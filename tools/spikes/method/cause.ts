/**
 * Prova E7: chi cade dal tetto 3 è distratto, perché è all'inizio, o è il passaggio a ingannare la mira?
 * Due mondi che danno le stesse cadute in quel punto; si conta quante partite servono per riconoscere quello giusto
 * nove volte su dieci, con tre modi di guardare. Uso: `node tools/spikes/method/cause.ts`.
 */
import { readFileSync } from 'node:fs';

let state = 7;
const random = (): number => { state = (state + 0x6d2b79f5) >>> 0; let t = Math.imul(state ^ (state >>> 15), 1 | state); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32; };
const normal = (sd: number): number => sd * Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
const density = (x: number, sd: number): number => Math.exp(-0.5 * (x / sd) ** 2) / sd;
/** Probabilità di sbagliare oltre `limit` gradi, con errore tipico `sd`. */
const beyond = (limit: number, sd: number): number => { const z = limit / sd / Math.SQRT2; const t = 1 / (1 + 0.3275911 * z); return t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429)))) * Math.exp(-z * z); };

const JUMPS = 14;
/** Gradi di errore perdonati: il salto di spigolo ne perdona 8, gli altri 20 (`tools/spikes/corner_jump.ts`). */
const [CORNER, STRAIGHT] = [8, 20];
/** Errore tipico di mira: dalla partita 003, mediana 3 gradi, cioè circa 4,4 di deviazione standard. */
const BASE = 4.4;
interface Place { corner: number }
/** Distratto: mira peggiore in tutti i primi salti. Passaggio: mira peggiore solo su quello, ovunque stia. */
const distracted = (jump: number, strength: number): number => 1 + strength * Math.exp(-jump / 2.5);
const errors = (world: 'posto' | 'passaggio', jump: number, { corner }: Place, strength: number): number =>
  BASE * (world === 'posto' ? distracted(jump, strength) : jump === corner ? distracted(3, strength) : 1);

type Look = 'cadute' | 'mira';
function plays(look: Look, corners: number[], strength: number, count: number): number {
  let right = 0;
  const times = 1500;
  for (let i = 0; i < times; i++) {
    const world = i % 2 === 0 ? 'posto' : 'passaggio';
    let evidence = 0;
    for (let play = 0; play < count; play++) {
      const corner = corners[play % corners.length]!;
      for (let jump = 0; jump < JUMPS; jump++) {
        const aim = normal(errors(world, jump, { corner }, strength));
        const [a, b] = [errors('posto', jump, { corner }, strength), errors('passaggio', jump, { corner }, strength)];
        if (look === 'mira') evidence += Math.log(density(aim, a) / density(aim, b));
        else {
          const limit = jump === corner ? CORNER : STRAIGHT;
          const [pa, pb] = [beyond(limit, a), beyond(limit, b)];
          evidence += Math.abs(aim) > limit ? Math.log(pa / pb) : Math.log((1 - pa) / (1 - pb));
        }
      }
    }
    const said = evidence > 1e-9 ? 'posto' : evidence < -1e-9 ? 'passaggio' : random() < 0.5 ? 'posto' : 'passaggio';
    if (said === world) right++;
  }
  return right / times;
}
const needed = (look: Look, corners: number[], strength: number): string => {
  for (const count of [1, 2, 3, 4, 5, 7, 10, 15, 20, 30, 50, 80, 120]) if (plays(look, corners, strength, count) >= 0.9) return `${count} partite`;
  return 'più di 120 partite';
};
for (const strength of [0.6, 1.2, 2]) {
  console.log(`Distrazione ${strength}: al tetto 3 si sbaglia mira ${distracted(3, strength).toFixed(2)} volte più del solito, e si cade ${Math.round(beyond(CORNER, BASE * distracted(3, strength)) * 100)} volte su 100`);
  console.log(`  solo cadute, livello com'è:              ${needed('cadute', [3], strength)}`);
  console.log(`  solo cadute, salto spostato una volta su due: ${needed('cadute', [3, 11], strength)}`);
  console.log(`  mira di ogni salto, livello com'è:       ${needed('mira', [3], strength)}`);
  console.log(`  mira di ogni salto, salto spostato:      ${needed('mira', [3, 11], strength)}`);
}

// La partita vera: che cosa dice, con gli stessi due mondi?
const { aim_raw } = JSON.parse(readFileSync(new URL('../../../examples/tetti-al-tramonto/playtests/play_003.json', import.meta.url), 'utf8')) as { aim_raw: string };
const aims = aim_raw.split(', ').filter((item) => !item.startsWith('t')).map((item) => item.split(' ')).map(([from, degrees]) => [Number(from), Number(degrees)] as const).filter(([, degrees]) => Math.abs(degrees) < 30);
for (const strength of [0.6, 1.2, 2]) {
  const evidence = aims.reduce((sum, [jump, aim]) => sum + Math.log(density(aim, errors('posto', jump, { corner: 3 }, strength)) / density(aim, errors('passaggio', jump, { corner: 3 }, strength))), 0);
  console.log(`Partita 003, distrazione ${strength}: ${evidence > 0 ? `${Math.exp(evidence).toFixed(1)} a 1 per la distrazione` : `${Math.exp(-evidence).toFixed(1)} a 1 per il passaggio`}`);
}
