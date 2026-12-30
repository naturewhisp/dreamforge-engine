/**
 * Prova per l'ADR-024: dalle risposte di chi ha giocato a due varianti da rigiocare. Chi ha provato
 * l'ultima versione si è annoiato dove non c'erano ostacoli e innervosito ai salti troppo lunghi alla fine.
 * Una cosa alla volta: prima si accorciano i salti, poi la difficoltà torna con gli ostacoli.
 * Uso: `node examples/tetti-al-tramonto/playtests/pilot_002_variants.ts [file di uscita]`. Dura circa tre minuti.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { evaluateLevel, GameSimulation, levelHash, playtest, TICK_RATE, tour, type GameConcept, type Level } from '@dreamforge/engine-web';
import { compile, decompile, type Blueprint, type Step } from '../../../agent-runtime/src/blueprint.ts';

const folder = new URL('../', import.meta.url);
const concept = JSON.parse(readFileSync(new URL('concept.json', folder), 'utf8')) as GameConcept;
const published = (JSON.parse(readFileSync(new URL('levels/versions.json', folder), 'utf8')) as { label: string; level: Level }[]).find(({ label }) => label === 'Da sola')!.level;

/** Passaggi da cambiare, contati dal primo salto. */
type Edits = Record<number, Partial<Step>>;
const edit = ({ seed, steps }: Blueprint, edits: Edits): Blueprint => ({ seed, steps: steps.map((step, index) => ({ ...step, ...edits[index + 1] })) });
const original = decompile(published);
const shorter = edit(original, { 12: { gap: 4.2 }, 14: { gap: 3.9 } });
const obstacles = edit(shorter, { 5: { hazard: true }, 6: { hazard: true }, 12: { hazard: true }, 14: { gap: 3, travel: 3 }, 15: { gap: 3 } });

const longest = (times: number[], end: number): number => Math.max(...[...times, end].map((time, index, all) => time - (all[index - 1] ?? 0)));
const results = Object.entries({ original, shorter, obstacles }).map(([name, blueprint]) => {
  const level = compile(blueprint, concept, `level_${name}`);
  const card = evaluateLevel(level, concept, { seed: 99, trials: 60 });
  // Una piattaforma mobile è facile o difficile a seconda di quando ci si arriva: si fa la media su otto momenti.
  const moments = Array.from({ length: 8 }, (_, moment) => {
    const moved = structuredClone(level);
    for (const mover of moved.rules.movers) mover.phase = moment / 8;
    return playtest(moved, { seed: 7, trials: 80 }).edges.map(({ success_rate }) => 1 - success_rate);
  });
  const failures = moments[0]!.map((_, index) => Math.round((100 * moments.reduce((sum, edges) => sum + (edges[index] ?? 1), 0)) / moments.length));
  const full = tour(level);
  const touched: number[] = [];
  const sim = new GameSimulation(level);
  const special = new Set([...level.rules.movers.map(({ entity_id }) => entity_id), ...level.rules.hazard_ids.map((id) => id.replace('hazard', 'platform'))]);
  for (const input of full?.tape ?? []) {
    sim.step(input);
    if (sim.state.ground && special.has(sim.state.ground)) touched.push(sim.state.tick / TICK_RATE);
  }
  sim.dispose();
  console.log(`\n${name}: voto ${Math.round(card.total * 100)}, bloccata da: ${card.blocked_by.join('; ') || 'niente'}`);
  console.log(`  fallimenti per passaggio: ${failures.join(' ')} (media ${Math.round(failures.reduce((sum, value) => sum + value, 0) / failures.length)}, massimo ${Math.max(...failures)})`);
  console.log(`  partita con ${full?.collected.length} monete in ${full?.duration_s.toFixed(1)} s; tratto più lungo senza ostacoli: ${longest(touched, full?.duration_s ?? 0).toFixed(1)} s`);
  return { name, total: card.total, aspects: card.aspects, failures, level_hash: levelHash(level), level };
});
if (process.argv[2]) writeFileSync(process.argv[2], `${JSON.stringify(results)}\n`);
