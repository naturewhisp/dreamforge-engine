/**
 * Prova per l'ADR-029: quanto perdona un salto a chi non mira alla perfezione. Due tetti di 5 m, uno di
 * fronte all'altro oppure spigolo contro spigolo. Si parte spostati di lato e con la mira storta, si tiene
 * la leva ferma come fa un pollice, si salta sul bordo. Uso: `node tools/spikes/corner_jump.ts [vuoto...]`.
 */
import { GameSimulation, type GameConcept, type Level } from '@dreamforge/engine-web';
import { readFileSync } from 'node:fs';
import { compile, type Step } from '../../agent-runtime/src/blueprint.ts';

const concept = JSON.parse(readFileSync(new URL('../../examples/demo_game/concept.json', import.meta.url), 'utf8')) as GameConcept;
const step = (over: Partial<Step>): Step => ({ direction: 0, gap: 2, rise: 0, width: 5, depth: 5, hazard: false, travel: 0, detour: null, ...over });
const build = (direction: number, gap: number): Level => compile({ seed: 1, steps: [step({ direction, gap })] }, concept, 'level_corner');
const DEGREES = Array.from({ length: 41 }, (_, index) => 2 * (index - 20));
/** Spostamenti di lato alla partenza: nessuno arriva sempre al centro esatto. */
const SIDES = [-1, -0.5, 0, 0.5, 1];

function lands(level: Level, heading: number, side: number, degrees: number): boolean {
  const angle = ((heading * 45 + degrees) * Math.PI) / 180;
  const [ux, uz] = [Math.cos((heading * Math.PI) / 4), Math.sin((heading * Math.PI) / 4)];
  const [dx, dz] = [Math.cos(angle), Math.sin(angle)];
  const sim = new GameSimulation(level);
  try {
    // Ci si sposta di lato, poi si corre e si salta quando manca meno di un passo al bordo.
    for (let tick = 0; tick < 90 && Math.hypot(sim.feet[0] + uz * side, sim.feet[2] - ux * side) > 0.05; tick++) {
      const [x, z] = [-uz * side - sim.feet[0], ux * side - sim.feet[2]];
      const far = Math.hypot(x, z);
      sim.step({ x: (x / far) * Math.min(1, far), z: (z / far) * Math.min(1, far), jump: false });
    }
    for (let tick = 0; tick < 240; tick++) {
      const [x, , z] = sim.feet;
      const edge = Math.min(dx === 0 ? 99 : (2.5 - Math.sign(dx) * x) / Math.abs(dx), dz === 0 ? 99 : (2.5 - Math.sign(dz) * z) / Math.abs(dz));
      sim.step({ x: dx, z: dz, jump: sim.state.ground === 'platform_00' && edge < 0.12 });
      // Il traguardo sta al centro del secondo tetto: toccarlo vuol dire essere arrivati.
      if (sim.state.ground === 'platform_01' || sim.state.status === 'completed') return true;
      if (sim.state.deaths > 0) return false;
    }
    return false;
  } finally {
    sim.dispose();
  }
}

const gaps = process.argv.length > 2 ? process.argv.slice(2).map(Number) : [3.57, 4.07, 4.27];
for (const gap of gaps) for (const [name, heading] of [['di fronte', 0], ['spigolo contro spigolo', 1]] as const) {
  const level = build(heading, gap);
  const centre = DEGREES.filter((degrees) => lands(level, heading, 0, degrees));
  const all = SIDES.flatMap((side) => DEGREES.map((degrees) => lands(level, heading, side, degrees)));
  console.log(`vuoto ${gap} m, ${name}: dal centro riesce con la mira tra ${centre[0] ?? '-'}° e ${centre.at(-1) ?? '-'}°; in tutto ${Math.round((100 * all.filter(Boolean).length) / all.length)}% delle partenze`);
}
