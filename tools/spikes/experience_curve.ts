/**
 * Prova per l'ADR-024: gli ingredienti del divertimento che il motore può misurare. Non dicono se un
 * livello diverte: descrivono che cosa succede a chi gioca, secondo per secondo, e danno a chi giudica
 * qualcosa di preciso su cui ragionare. Uso: `node tools/spikes/experience_curve.ts <versions.json di un gioco>`.
 */
import { readFileSync } from 'node:fs';
import { GameSimulation, playtest, TICK_RATE, type EdgeReport, type Level } from '@dreamforge/engine-web';

interface Version { label: string; level: Level; tour: { tape: [number, number, number, number][] } }
const file = process.argv[2] ?? new URL('../../examples/demo_game/levels/versions.json', import.meta.url);
const versions = JSON.parse(readFileSync(file, 'utf8')) as Version[];

/** Un passaggio è una novità se chi gioca non ne ha ancora visto uno così. */
const kind = ({ mechanic, gap, rise }: EdgeReport): string => [mechanic, gap < 3.4 ? 'corto' : 'lungo', rise > 0.3 ? 'sale' : rise < -0.3 ? 'scende' : 'piano'].join(' ');
const longest = (times: number[], end: number): number => Math.max(...[...times, end].map((time, index, all) => time - (all[index - 1] ?? 0)));

for (const { label, level, tour } of versions) {
  // Tensione: quanti tentativi falliscono con errori umani. Stesse prove dei voti pubblicati.
  const { edges } = playtest(level, { seed: 99, trials: 60 });
  const tension = edges.map(({ success_rate }) => Math.round((1 - success_rate) * 100));
  const seen = new Set<string>();
  const fresh = edges.filter((edge) => !seen.has(kind(edge)) && seen.add(kind(edge)));
  // Momenti di respiro: dopo un passaggio duro, uno nettamente più facile.
  const rests = tension.filter((value, index) => index > 0 && value <= tension[index - 1]! - 10).length;

  const sim = new GameSimulation(level);
  const rewards: number[] = [];
  const news: number[] = [];
  const met = new Set<string>();
  const novel = new Map(fresh.map(({ from, to }) => [`${from} ${to}`, true]));
  let ground = sim.state.ground;
  for (const [x, z, jump, ticks] of tour.tape) for (let tick = 0; tick < ticks; tick++) {
    sim.step({ x, z, jump: jump === 1 });
    const now = sim.state.tick / TICK_RATE;
    if (sim.events.includes('collect') || sim.events.includes('complete')) rewards.push(now);
    if (sim.state.ground && sim.state.ground !== ground) {
      const step = `${ground} ${sim.state.ground}`;
      if (novel.has(step) && !met.has(step)) { met.add(step); news.push(now); }
      ground = sim.state.ground;
    }
  }
  const end = sim.state.tick / TICK_RATE;
  sim.dispose();
  console.log(`\n${label} (${end.toFixed(1)} s)`);
  console.log(`  tensione per passaggio: ${tension.join(' ')}`);
  console.log(`  tipi di passaggio: ${fresh.length} su ${edges.length}; respiri dopo un punto duro: ${rests}`);
  console.log(`  premi: ${rewards.map((time) => time.toFixed(1)).join(', ')} s; attesa più lunga tra due premi: ${longest(rewards, end).toFixed(1)} s`);
  console.log(`  novità: ${news.map((time) => time.toFixed(1)).join(', ') || 'nessuna'} s; tratto più lungo senza novità: ${longest(news, end).toFixed(1)} s`);
}
