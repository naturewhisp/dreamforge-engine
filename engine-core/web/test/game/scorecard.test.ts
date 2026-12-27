import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { ASPECTS, evaluateLevel } from '../../src/game/scorecard.ts';
import type { GameConcept } from '../../src/game/types.ts';
import { block, exampleLevel, levelWith } from './helpers.ts';

const concept: GameConcept = JSON.parse(readFileSync(new URL('../../../../contracts/examples/game_concept/valid/rooftops.json', import.meta.url), 'utf8'));
const straight = (count: number, gap: number) => {
  const platforms = Array.from({ length: count }, (_, i) => block(`platform_0${i}`, [i * (4 + gap), -0.5, 0], [4, 1, 4]));
  return levelWith(platforms, { goalAt: [(count - 1) * (4 + gap), 0] });
};

test('un livello valido ha un voto da 0 a 1 per ogni aspetto', () => {
  const card = evaluateLevel(exampleLevel(), concept);
  assert.deepEqual(card.blocked_by, []);
  assert.deepEqual(Object.keys(card.aspects).sort(), [...ASPECTS].sort());
  for (const value of [...Object.values(card.aspects), card.total]) assert.ok(value >= 0 && value <= 1, JSON.stringify(card.aspects));
});

test('un livello impossibile o scorretto è bloccato, qualunque sia il resto', () => {
  assert.match(evaluateLevel(straight(3, 9), concept).blocked_by.join(), /non è raggiungibile/);
  const floating = exampleLevel();
  floating.scene.entities.find(({ id }) => id === 'goal_01')!.transform.position[1] += 1;
  assert.match(evaluateLevel(floating, concept).blocked_by.join(), /support\.gap/);
  const invalid = exampleLevel();
  invalid.rules.goal_id = 'nowhere';
  assert.match(evaluateLevel(invalid, concept).blocked_by.join(), /goal_id/);
});

test('una piattaforma mobile che attraversa un’altra blocca il livello', () => {
  const level = levelWith([block('platform_00', [0, -0.5, 0], [4, 1, 4]), block('platform_01', [6, -0.5, 0], [4, 1, 4]), block('platform_02', [3, -0.5, 6], [3, 1, 2])], {
    goalAt: [6, 0], movers: [{ entity_id: 'platform_02', offset: [0, 0, -9], period_s: 5, phase: 0 }],
  });
  assert.match(evaluateLevel(level, concept).blocked_by.join(), /platform_02 urta/);
});

test('salti tutti uguali valgono meno di salti diversi', () => {
  const mixed = levelWith([
    block('platform_00', [0, -0.5, 0], [4, 1, 4]), block('platform_01', [6, 0.3, 0], [4, 1, 4]), block('platform_02', [6, 0.3, 7], [4, 1, 4]),
    block('platform_03', [13, -0.7, 7], [4, 1, 4]), block('platform_04', [20.5, -0.7, 7], [4, 1, 4]),
  ], { goalAt: [20.5, 7] });
  assert.ok(evaluateLevel(mixed, concept).aspects.variety > evaluateLevel(straight(5, 2), concept).aspects.variety + 0.2);
});

test('la curva di difficoltà premia la crescita voluta dal concept', () => {
  const gaps = (widths: number[]) => {
    let x = 0;
    const platforms = [block('platform_00', [0, -0.5, 0], [4, 1, 4]), ...widths.map((width, i) => block(`platform_0${i + 1}`, [(x += 4 + width), -0.5, 0], [4, 1, 4]))];
    return levelWith(platforms, { goalAt: [x, 0] });
  };
  const rising = evaluateLevel(gaps([2, 3.9, 4.1, 4.3, 4.6]), concept).aspects.difficulty;
  const falling = evaluateLevel(gaps([4.6, 4.3, 4.1, 3.9, 2]), concept).aspects.difficulty;
  assert.ok(rising > falling + 0.1, `${rising} contro ${falling}`);
});

test('le monete di lato valgono solo se si possono prendere', () => {
  const base = [block('platform_00', [0, -0.5, 0], [4, 1, 4]), block('platform_01', [6, -0.5, 0], [4, 1, 4]), block('platform_02', [12, -0.5, 0], [4, 1, 4])];
  const reachable = levelWith([...base, block('platform_09', [6, -0.5, 6], [3, 1, 3])], { goalAt: [12, 0], coins: [[6, 0.8, 6]] });
  const lost = levelWith(base, { goalAt: [12, 0], coins: [[6, 9, 6]] });
  assert.ok(evaluateLevel(reachable, concept).aspects.exploration > 0.3);
  assert.equal(evaluateLevel(lost, concept).aspects.exploration, 0);
});

test('una meta coperta da un ostacolo è meno leggibile', () => {
  const open = straight(4, 2);
  const covered = straight(4, 2);
  covered.scene.entities.push(block('banner_01', [5.7, 1.95, 0], [0.4, 0.7, 4]));
  assert.equal(evaluateLevel(open, concept).aspects.readability, 1);
  assert.ok(evaluateLevel(covered, concept).aspects.readability < 1);
});

test('un vicolo cieco blocca il livello anche se il traguardo si può raggiungere', () => {
  const level = levelWith([block('platform_00', [0, -0.5, 0], [4, 1, 4]), block('platform_01', [6, -0.5, 0], [4, 1, 4]), block('pit_01', [6, -4, 6], [4, 1, 4])], { goalAt: [6, 0] });
  const card = evaluateLevel(level, concept);
  assert.deepEqual(card.blocked_by, ['vicolo cieco: da pit_01 non si arriva più al traguardo']);
  assert.equal(card.total, 0);
});

test('un traguardo che dall’ultimo passaggio non si vede blocca il livello', () => {
  const platforms = [block('platform_00', [0, -0.5, 0], [4, 1, 4]), block('platform_01', [6, -0.5, 0], [4, 1, 4]), block('platform_02', [12.5, -0.5, 0], [5, 1, 5])];
  const open = levelWith(platforms, { goalAt: [13.5, 0] });
  // Una tenda sospesa dietro la partenza: non ostacola nessuno, ma copre la telecamera.
  const hidden = levelWith(platforms, { goalAt: [13.5, 0], extra: [block('curtain_01', [-1, 3.4, 0], [0.2, 1.2, 8])] });
  assert.deepEqual(evaluateLevel(open, concept).blocked_by, []);
  const { blocked_by, playtest } = evaluateLevel(hidden, concept);
  assert.ok(playtest?.completable);
  assert.match(blocked_by.join(), /traguardo nascosto/);
});
