/** Le versioni pubblicate nella pagina del gioco: ciò che si guarda deve essere ciò che è stato misurato. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { levelHash } from '../../src/game/level_delta.ts';
import { GameSimulation, TICK_RATE } from '../../src/game/simulation.ts';
import type { Level } from '../../src/game/types.ts';

type Tape = [x: number, z: number, jump: number, ticks: number][];
interface Version { label: string; level: Level; level_hash: string; tape: Tape; duration_s: number; tour: { tape: Tape; duration_s: number; collected: number } }
const versions = JSON.parse(readFileSync(new URL('../../../../examples/games/rooftops/versions.json', import.meta.url), 'utf8')) as Version[];

for (const { label, level, level_hash, tape, duration_s, tour } of versions) {
  test(`${label}: la partita mostrata prende tutte le monete e arriva senza cadere`, () => {
    assert.equal(levelHash(level), level_hash);
    const play = (inputs: Tape) => {
      const sim = new GameSimulation(level);
      for (const [x, z, jump, ticks] of inputs) for (let tick = 0; tick < ticks; tick++) sim.step({ x, z, jump: jump === 1 });
      const { status, deaths, tick, collected } = sim.state;
      sim.dispose();
      return { status, deaths, seconds: tick / TICK_RATE, coins: collected.length };
    };
    const coins = level.rules.collectible_ids.length;
    assert.deepEqual(play(tour.tape), { status: 'completed', deaths: 0, seconds: tour.duration_s, coins });
    assert.equal(tour.collected, coins);
    const short = play(tape);
    assert.deepEqual([short.status, short.deaths, short.seconds], ['completed', 0, duration_s]);
  });
}
