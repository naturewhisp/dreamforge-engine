/** Il giocatore con limiti umani, sui giochi di salti. I numeri contro le persone stanno in docs/ricerche/006. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { playtest } from '../../src/game/playtest.ts';
import { GameSimulation } from '../../src/game/simulation.ts';
import type { Level } from '../../src/game/types.ts';
import { Jumping, play } from '../../src/play/jumper.ts';
import { PROFILES } from '../../src/play/profiles.ts';

const versions = JSON.parse(readFileSync(new URL('../../../../examples/tetti-al-tramonto/levels/versions.json', import.meta.url), 'utf8')) as { label: string; level: Level }[];
const last = versions.at(-1)!.level;

test('senza limiti finisce ogni versione con tutte le monete e senza cadere, e nessuno gli ha insegnato come', () => {
  for (const { label, level } of versions) {
    const { completed, falls, collected } = play(level, { ...PROFILES.perfetto, seed: 1 });
    assert.deepEqual([completed, falls, collected], [true, [], level.rules.collectible_ids.length], label);
  }
});

test('ciò che ha premuto, rigiocato, dà la stessa partita', () => {
  const played = play(last, { ...PROFILES.medio, seed: 3 });
  assert.deepEqual(play(last, { ...PROFILES.medio, seed: 3 }), played);
  const sim = new GameSimulation(last);
  for (const [x, z, jump, ticks] of played.inputs) for (let tick = 0; tick < ticks; tick++) sim.step({ x, z, jump: jump === 1 });
  assert.deepEqual([sim.state.status === 'completed', sim.state.deaths, sim.state.collected.length], [played.completed, played.falls.length, played.collected]);
});

test('ciò che immagina somiglia a ciò che succede: su un salto intero sbaglia di meno di dieci centimetri', () => {
  const game = new Jumping(last);
  const sim = new GameSimulation(last);
  sim.step({ x: 0, z: 0, jump: false });
  const image = game.blur(game.look({ sim, yaw: 0, still: 0, next: 0, tilt: 0.475, level: 0 }), [0, 0, 0], () => true);
  for (let tick = 0; tick < 70; tick++) {
    const jump = tick >= 20 && tick < 27 ? 1 : 0;
    sim.step({ x: Math.cos(image.yaw), z: Math.sin(image.yaw), jump: jump === 1 });
    game.imagine(image, { dir: 0, jump, look: 0 });
    const [x, y, z] = sim.feet;
    assert.ok(Math.hypot(image.x - x, image.y - y, image.z - z) < 0.1, `passo ${tick}`);
  }
  assert.equal(game.world.solids[image.ground]!.id, sim.state.ground);
});

test('in volo l’altezza inganna: si crede di essere più avanti, e meno se si guarda più dall’alto', () => {
  const game = new Jumping(last, 0.3);
  const sim = new GameSimulation(last);
  for (let tick = 0; tick < 20; tick++) sim.step({ x: 0, z: 0, jump: tick === 3 });
  const believed = (tilt: number) => { const image = game.look({ sim, yaw: 0, still: 0, next: 0, tilt, level: 0 }); return game.blur(image, [0, 0, 0], () => true).x - image.x; };
  assert.ok(believed(0.475) > 0.3, `${believed(0.475)}`);
  assert.ok(believed(0.63) < believed(0.475) * 0.8);
});

test('trova la strada dove il giocatore di oggi dice che non c’è', () => {
  // Tolti gli spuntoni dal tetto 11 il livello è più facile, ma `playtest` stacca nel punto sbagliato e lo dichiara impossibile.
  const easier = structuredClone(last);
  easier.rules.hazard_ids = easier.rules.hazard_ids.filter((id) => id !== 'hazard_11');
  easier.scene.entities = easier.scene.entities.filter(({ id }) => id !== 'hazard_11');
  assert.equal(playtest(easier, { trials: 0 }).completable, false);
  const { completed, falls } = play(easier, { ...PROFILES.perfetto, seed: 1 });
  assert.deepEqual([completed, falls], [true, []]);
});

test('un livello che non si può fare resta impossibile anche per lui', () => {
  const wall = structuredClone(last);
  wall.scene.entities.find(({ id }) => id === 'platform_12')!.transform.position[0] += 6;
  assert.throws(() => play(wall, { ...PROFILES.perfetto, seed: 1 }), /non si vede nessuna strada/);
});
