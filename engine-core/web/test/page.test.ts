/** La pagina del gioco vera, in un browser, con un orologio finto: dal menu alla festa al pannello. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { launchBrowser } from '../src/render/renderer.ts';

const app = (file: string) => fileURLToPath(new URL(`../app/${file}`, import.meta.url));

interface Film { step(seconds: number): string }

test('il giocatore simulato arriva alla lanterna, si festeggia, e solo dopo torna il pannello', async () => {
  const { outputFiles } = await build({ entryPoints: [app('main.ts')], bundle: true, write: false, format: 'esm', target: 'es2022', legalComments: 'none' });
  const browser = await launchBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 320, height: 200 } });
    const problems: string[] = [];
    page.on('pageerror', (error) => problems.push(error.message));
    await page.route('**/*', (route) => {
      const { host, pathname } = new URL(route.request().url());
      if (host !== 'game.local') return route.abort();
      return pathname === '/game.js' ? route.fulfill({ contentType: 'text/javascript', body: outputFiles[0]!.text }) : route.fulfill({ contentType: 'text/html', body: readFileSync(app('index.html')) });
    });
    await page.addInitScript(() => {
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
      Object.assign(globalThis, { film: { step } });
    });
    await page.goto('http://game.local/');
    await page.waitForFunction(() => !document.querySelector<HTMLButtonElement>('#watch')!.disabled);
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
    // 3 a 1 è il minimo per le scritte grandi o in grassetto; al pulsante acceso ne mancava la metà.
    for (const { label, ratio } of contrast) assert.ok(ratio >= 3, `«${label}» si legge male: contrasto ${ratio.toFixed(1)}`);

    await page.click('#watch');
    const phases: { mode: string; at: number }[] = [];
    for (let at = 0.1; at < 30 && phases.at(-1)?.mode !== 'menu'; at += 0.1) {
      const mode = await page.evaluate((seconds) => (globalThis as unknown as { film: Film }).film.step(seconds), at);
      if (phases.at(-1)?.mode !== mode) phases.push({ mode, at });
    }
    assert.deepEqual(phases.map(({ mode }) => mode), ['playing', 'party', 'menu']);
    assert.ok(phases[2]!.at - phases[1]!.at > 3, 'la festa dura abbastanza da vederla');
    assert.equal(await page.textContent('#title'), 'Si può fare');
    assert.deepEqual(problems, []);
  } finally {
    await browser.close();
  }
});
