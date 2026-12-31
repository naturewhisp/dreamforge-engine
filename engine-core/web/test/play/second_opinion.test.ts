/** Un livello non si butta senza un secondo parere (ADR-044). */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { playtest } from '../../src/game/playtest.ts';
import { evaluateLevel } from '../../src/game/scorecard.ts';
import { GameSimulation } from '../../src/game/simulation.ts';
import type { GameConcept, Level } from '../../src/game/types.ts';
import { fullTour, showWay } from '../../src/play/second_opinion.ts';

const read = (path: string) => JSON.parse(readFileSync(new URL(`../../../../examples/tetti-al-tramonto/${path}`, import.meta.url), 'utf8'));
const concept = read('concept.json') as GameConcept;
const last = (read('levels/versions.json') as { level: Level }[]).at(-1)!.level;

/** Tolti gli spuntoni dal tetto 11 il livello è più facile, ma il primo giocatore stacca nel punto sbagliato e lo dichiara impossibile. */
const easier = structuredClone(last);
easier.rules.hazard_ids = easier.rules.hazard_ids.filter((id) => id !== 'hazard_11');
easier.scene.entities = easier.scene.entities.filter(({ id }) => id !== 'hazard_11');
/** Uno dei quattro livelli buttati per errore dalla squadra il 30 e 31 dicembre 2026, prima del secondo parere. */
const rejected = JSON.parse(readFileSync(new URL('./rejected_level.json', import.meta.url), 'utf8')) as Level;
/** Qui il tetto dopo è troppo lontano per chiunque. */
const wall = structuredClone(last);
for (const { id, support, transform } of wall.scene.entities) if (id === 'platform_12' || (support.type !== 'none' && support.target_id === 'platform_12')) transform.position[0] += 6;

const replay = (level: Level, tape: { x: number; z: number; jump: boolean }[]) => {
  const sim = new GameSimulation(level);
  try {
    for (const input of tape) sim.step(input);
    return [sim.state.status, sim.state.deaths, sim.state.collected.length] as const;
  } finally {
    sim.dispose();
  }
};

test('un livello che si può finire non si butta: decide il secondo parere, e la sua partita è la prova', () => {
  assert.equal(playtest(easier, { trials: 0 }).completable, false);
  const { blocked_by, playtest: report, total } = evaluateLevel(easier, concept, { trials: 16 });
  assert.deepEqual(blocked_by, []);
  assert.deepEqual(replay(easier, report!.tape).slice(0, 2), ['completed', 0]);
  assert.ok(total > 0.3, `${total}`);
});

test('si sa quali passaggi ha dimostrato, e anche quelli hanno una difficoltà misurata', () => {
  assert.match(playtest(rejected, { trials: 0 }).reason!, /platform_10 non è raggiungibile/);
  const report = playtest(rejected, { trials: 40, show: showWay });
  assert.deepEqual(report.shown, ['platform_02 platform_03']);
  assert.equal(report.edges.length, 10);
  const { success_rate } = report.edges[2]!;
  assert.ok(success_rate > 0.4 && success_rate < 1, `${success_rate}`);
  assert.equal(playtest(last, { trials: 0, show: showWay }).shown, undefined, 'dove il primo sa fare da solo, il secondo non si chiama');
});

test('se nemmeno il secondo trova una strada, il livello resta bloccato e il motivo è quello di prima', () => {
  assert.equal(showWay(wall), null);
  assert.deepEqual(evaluateLevel(wall, concept).blocked_by, [playtest(wall).reason]);
});

test('anche il giro da filmare c’è, e non cade mai', () => {
  const tour = fullTour(easier)!;
  const [status, deaths, collected] = replay(easier, tour.tape);
  assert.deepEqual([status, deaths, collected], ['completed', 0, tour.collected.length]);
  assert.equal(fullTour(wall), null);
});
