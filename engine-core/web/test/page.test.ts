/** La pagina del gioco vera, in un browser, con un orologio finto: dal menu alla festa al pannello. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import type { Page } from 'playwright-core';
import { launchBrowser } from '../src/render/renderer.ts';

const app = (file: string) => fileURLToPath(new URL(`../app/${file}`, import.meta.url));

interface Film { step(seconds: number): string }

/** Apre la pagina vera con un orologio finto e la passa alla prova. Il gioco è quello dimostrativo. */
const DEMO = JSON.parse(readFileSync(new URL('../../../examples/demo_game/levels/versions.json', import.meta.url), 'utf8')) as { label: string }[];
async function withPage(trial: unknown, run: (page: Page, problems: string[]) => Promise<void>): Promise<void> {
  const { outputFiles } = await build({ entryPoints: [app('main.ts')], bundle: true, write: false, format: 'esm', target: 'es2022', legalComments: 'none' });
  const browser = await launchBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 320, height: 200 } });
    const problems: string[] = [];
    page.on('pageerror', (error) => problems.push(error.message));
    await page.route('**/*', (route) => {
      const { host, pathname } = new URL(route.request().url());
      if (host !== 'game.local') return route.abort();
      if (pathname === '/game.js') return route.fulfill({ contentType: 'text/javascript', body: '' });
      return pathname === '/engine.js' ? route.fulfill({ contentType: 'text/javascript', body: outputFiles[0]!.text }) : route.fulfill({ contentType: 'text/html', body: readFileSync(app('index.html')) });
    });
    await page.addInitScript((given) => {
      let [clock, queue]: [number, FrameRequestCallback[]] = [0, []];
      performance.now = () => clock * 1000;
      window.requestAnimationFrame = (run) => queue.push(run);
      const step = (seconds: number) => {
        clock = seconds;
        const run = queue;
        queue = [];
        for (const one of run) one(clock * 1000);
        return (globalThis as unknown as { dreamforge: { mode(): string } }).dreamforge.mode();
      };
      Object.assign(globalThis, { film: { step }, dreamforgeGame: given });
    }, { title: 'Gioco di prova', lead: 'Una frase.', versions: DEMO, trial });
    await page.goto('http://game.local/');
    await page.waitForFunction(() => !document.querySelector<HTMLButtonElement>('#play')!.disabled);
    await run(page, problems);
    assert.deepEqual(problems, []);
  } finally {
    await browser.close();
  }
}
const step = (page: Page, at: number) => page.evaluate((seconds) => (globalThis as unknown as { film: Film }).film.step(seconds), at);

test('il giocatore simulato arriva alla lanterna, si festeggia, e solo dopo torna il pannello', () => withPage(null, async (page) => {
  await page.click('#versions button');
  await page.click('#sound');
  const contrast = await page.evaluate(() => {
    const light = (color: string) => {
      const [r, g, b] = color.match(/\d+/g)!.slice(0, 3).map((part) => Number(part) / 255).map((part) => (part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4)) as [number, number, number];
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    return [...document.querySelectorAll('button')].filter((button) => button.offsetParent).map((button) => {
      const { color, backgroundColor } = getComputedStyle(button);
      const [low, high] = [light(color), light(backgroundColor)].sort((a, b) => a - b) as [number, number];
      return { label: button.textContent, ratio: (high + 0.05) / (low + 0.05) };
    });
  });
  assert.ok(contrast.length > 4);
  assert.equal(await page.isVisible('#swap'), false, 'senza una prova aperta non si propone niente');
  // 3 a 1 è il minimo per le scritte grandi o in grassetto; al pulsante acceso ne mancava la metà.
  for (const { label, ratio } of contrast) assert.ok(ratio >= 3, `«${label}» si legge male: contrasto ${ratio.toFixed(1)}`);

  await page.click('#watch');
  const phases: { mode: string; at: number }[] = [];
  for (let at = 0.1; at < 30 && phases.at(-1)?.mode !== 'menu'; at += 0.1) {
    const mode = await step(page, at);
    if (phases.at(-1)?.mode !== mode) phases.push({ mode, at });
  }
  assert.deepEqual(phases.map(({ mode }) => mode), ['playing', 'party', 'menu']);
  assert.ok(phases[2]!.at - phases[1]!.at > 3, 'la festa dura abbastanza da vederla');
  assert.equal(await page.textContent('#title'), 'Si può fare');
}));

test('la prova alla cieca non mostra voti né percorsi, e racconta dove si è caduti', () => {
  const [level] = DEMO;
  return withPage({ trial_id: 'trial_test', open: true, levels: ['A', 'B'].map((label) => ({ ...level, label })) }, async (page) => {
    assert.deepEqual(await page.locator('#versions button b').allTextContents(), ['A', 'B']);
    assert.doesNotMatch((await page.textContent('#versions'))!, /[0-9]/, 'nessun voto sui pulsanti');
    assert.equal(await page.isVisible('#aspects'), false);
    assert.equal(await page.isVisible('#watch'), false, 'il simulato mostrerebbe il percorso');
    assert.equal(await page.isVisible('#recap'), false, 'prima di giocare non c’è niente da raccontare');

    await page.click('#play');
    await step(page, 0.1);
    await page.keyboard.down('KeyW');
    for (let at = 0.2; at < 4; at += 0.1) await step(page, at);
    await page.keyboard.up('KeyW');
    await page.click('#menu');
    const recap = await page.inputValue('#recap textarea');
    assert.match(recap, /^A: lasciato dopo 3,\d s, [1-9]\d* cadut[ae]: \d+ dalla partenza$/);
    assert.doesNotMatch((await page.textContent('#lead'))!, /simulato/);

    await page.click('#swap');
    assert.equal(await page.isVisible('#aspects'), true, 'le versioni con i voti restano a portata di mano');
    assert.equal(await page.locator('#versions button').count(), DEMO.length);
    assert.equal(await page.textContent('#title'), 'Gioco di prova');
  });
});
