/** Il giocatore con limiti umani, alla prova su un gioco che non è il nostro. P1, P2 e P3 vengono dalla ricerca di Cymatica. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Player, type Game, type Limits } from '../../src/play/player.ts';
import { runAway, waves, withLimits } from './dodge.ts';

/** Senza errori la prudenza non serve, anzi: chi si tiene lontano da tutto si fa chiudere in un angolo. */
const PERFECT: Limits = { delay: 0, notice: 0, eye: 0, hand: 0, horizon: 60, think: 4, caution: 0 };
/** I ritardi sono quelli proposti in Cymatica: 0,35, 0,55 e 0,70 secondi. */
const EXPERT: Limits = { delay: 9, notice: 21, eye: 0.1, hand: 1, horizon: 60, think: 6, caution: 1 };
const MEDIUM: Limits = { delay: 12, notice: 33, eye: 0.2, hand: 2, horizon: 50, think: 8, caution: 1 };
const NOVICE: Limits = { delay: 15, notice: 42, eye: 0.35, hand: 4, horizon: 40, think: 10, caution: 1 };

const SEEDS = Array.from({ length: 12 }, (_, index) => 100 + index);
const hits = (limits: Limits, level: { warning: number; crowd: number }) => SEEDS.reduce((sum, seed) => sum + withLimits(waves(seed, level), limits, seed).hits, 0) / SEEDS.length;
const HARD = { warning: 60, crowd: 4 };

test('P1: senza limiti quasi non viene colpito, e molto meno di chi scappa senza immaginare', () => {
  const perfect = hits(PERFECT, HARD);
  const fleeing = SEEDS.reduce((sum, seed) => sum + runAway(waves(seed, HARD)).hits, 0) / SEEDS.length;
  assert.ok(perfect <= 0.25, `${perfect} colpi`);
  assert.ok(fleeing > 1.5, `chi scappa: ${fleeing}`);
});

test('P2: il principiante prende più colpi del medio, il medio più dell’esperto', () => {
  const [novice, medium, expert] = [NOVICE, MEDIUM, EXPERT].map((limits) => hits(limits, HARD));
  assert.ok(novice! > medium! && medium! > expert!, `${novice} ${medium} ${expert}`);
});

test('P3: un livello reso più facile apposta costa meno colpi, a ogni abilità', () => {
  // A ognuno il livello che lo mette alla prova: chi non viene mai colpito non può migliorare.
  for (const [limits, warning] of [[NOVICE, 60], [MEDIUM, 45], [EXPERT, 38]] as const) {
    const hard = hits(limits, { warning, crowd: 4 });
    assert.ok(hits(limits, { warning: warning + 30, crowd: 4 }) < hard / 2, 'preavvisi più lunghi');
    assert.ok(hits(limits, { warning, crowd: 2 }) < hard, 'meno minacce');
  }
});

test('chi esita troppo prima o poi si butta, ma non subito', () => {
  // Un corridoio di pericolo tra qui e la meta: passarci accanto è un rischio pieno, restare fermi è gratis e inutile.
  const game: Game<{ x: number }, { x: number; since: number }, number> = {
    rest: { go: 0 }, upset: () => false, sights: () => [], looking: () => 0, look: ({ x }) => ({ x, since: 0 }), blur: (image) => image, copy: (image) => ({ ...image, since: 0 }),
    imagine: (image, { go }) => { image.x += go! * 0.1; image.since++; }, plans: () => [0, 1], move: (go) => ({ go }), settled: ({ since }) => since >= 10,
    cost: ({ x, since }) => ({ seconds: since / 60 + Math.max(0, 5 - x), risk: x > 0 && x < 3 ? 1 : 0 }),
  };
  const player = new Player(game, { ...PERFECT, caution: 6 }, 1);
  const truth = { x: 0 };
  let started = 0;
  for (let tick = 1; tick <= 1200 && truth.x < 4; tick++) { truth.x += player.act(truth).go! * 0.1; if (truth.x > 0) started ||= tick; }
  assert.ok(started > 60 && started < 600, `parte al passo ${started}`);
  assert.ok(truth.x >= 4);
});

test('dove non c’è niente da guadagnare la prudenza non si consuma', () => {
  // Sopravvivere e basta: l'esperto non deve stancarsi di stare attento.
  assert.ok(hits(EXPERT, HARD) <= 0.2, `${hits(EXPERT, HARD)} colpi`);
});

test('stesso seme, stessa partita', () => {
  assert.deepEqual(withLimits(waves(100, HARD), NOVICE, 7), withLimits(waves(100, HARD), NOVICE, 7));
});

test('non può reagire a ciò di cui non si è ancora accorto', () => {
  const [only] = waves(100, { warning: 20, crowd: 1, count: 1 });
  const threat = { ...only!, bar: null, x: 8, y: 4.5, size: 1.7 };
  assert.equal(withLimits([threat], { ...PERFECT, notice: 30 }, 1).hits, 1, 'si accende prima che la veda');
  assert.equal(withLimits([{ ...threat, shown: threat.lit - 80 }], { ...PERFECT, notice: 30 }, 1).hits, 0);
});

test('il motore comune non nomina nessun gioco', () => {
  const words = readFileSync(new URL('../../src/play/player.ts', import.meta.url), 'utf8').toLowerCase();
  for (const word of ['salt', 'tetto', 'piattaform', 'spunton', 'monet', 'platform', 'jump', 'roof', 'spike']) assert.ok(!words.includes(word), word);
});
