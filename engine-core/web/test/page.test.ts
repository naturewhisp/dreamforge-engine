/** La pagina del gioco vera, in un browser, con un orologio finto: dal menu alla festa al pannello. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import type { Page } from 'playwright-core';
import type { PlayRecord } from '../src/game/play_record.ts';
import { replayPlay } from '../src/game/play_review.ts';
import type { Level } from '../src/game/types.ts';
import { launchBrowser } from '../src/render/renderer.ts';

const app = (file: string) => fileURLToPath(new URL(`../app/${file}`, import.meta.url));

interface Film { step(seconds: number): string }

/** Apre la pagina vera con un orologio finto e la passa alla prova. Il gioco è quello dimostrativo. */
const DEMO = JSON.parse(readFileSync(new URL('../../../examples/demo_game/levels/versions.json', import.meta.url), 'utf8')) as { label: string }[];
async function withPage(trial: unknown, run: (page: Page, problems: string[]) => Promise<void>, music: string | null = null, prepare: (page: Page) => Promise<void> = async () => {}): Promise<void> {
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
    }, { title: 'Gioco di prova', lead: 'Una frase.', versions: DEMO, trial, music });
    await prepare(page);
    await page.goto('http://game.local/');
    await page.waitForFunction(() => !document.querySelector<HTMLButtonElement>('#play')!.disabled);
    await run(page, problems);
    assert.deepEqual(problems, []);
  } finally {
    await browser.close();
  }
}
const step = (page: Page, at: number) => page.evaluate((seconds) => (globalThis as unknown as { film: Film }).film.step(seconds), at);

type Saved = [path: string, body: { record: PlayRecord; label: string; saved_at: string; screen: { width: number; height: number; touch: boolean }; gaze: { tilt: number; looks: [number, number, number][] }; trial?: { trial_id: string; turn: number } }];
/** Un archivio finto, come quello che offre la piattaforma. `refuse` è il codice con cui rifiuta di scrivere. */
const archive = (refuse: string | null) => async (page: Page) => void await page.addInitScript((code) => {
  const saved: unknown[] = [];
  const db = { doc: (path: string) => ({ set: async (body: unknown) => { if (code) throw { code, message: 'rifiutato' }; saved.push([path, JSON.parse(JSON.stringify(body))]); } }) };
  Object.assign(globalThis, { saved, claude: { use: async (name: string) => (name === 'db' ? db : null) } });
}, refuse);
const saved = (page: Page) => page.evaluate(() => (globalThis as unknown as { saved: unknown[] }).saved) as Promise<Saved[]>;
async function walkOff(page: Page, from: number): Promise<void> {
  await page.click('#play');
  await step(page, from);
  await page.keyboard.down('KeyW');
  for (let at = from + 0.1; at < from + 3; at += 0.1) await step(page, at);
  await page.keyboard.up('KeyW');
  await page.click('#menu');
}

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
    assert.match(recap, /^A: lasciato dopo 3,\d s, [1-9]\d* cadut[ae]: \d+ dalla partenza nel vuoto senza saltare$/, 'camminando non si mira');

    await page.click('#play');
    await step(page, 4.1);
    await page.keyboard.down('KeyW');
    await page.keyboard.down('Space');
    for (let at = 4.2; at < 5.2; at += 0.05) await step(page, at);
    await page.keyboard.up('Space');
    await page.keyboard.up('KeyW');
    await page.click('#menu');
    assert.match((await page.inputValue('#recap textarea')).split('\n').slice(1).join('\n'), /^A: lasciato dopo 1,\d s, 0 cadute\n  mira: 0 [+-]\d+/);
    assert.doesNotMatch((await page.textContent('#lead'))!, /simulato/);

    await page.click('#swap');
    assert.equal(await page.isVisible('#aspects'), true, 'le versioni con i voti restano a portata di mano');
    assert.equal(await page.locator('#versions button').count(), DEMO.length);
    assert.equal(await page.textContent('#title'), 'Gioco di prova');
  });
});

test('una prova con una scaletta dice che cosa giocare adesso, usa la sua inclinazione, e chi lascia a metà la rifà', () => {
  const [level] = DEMO;
  const levels = [{ ...level, label: 'Riscaldamento', tilt: 0.5 }, { ...level, label: 'A', tilt: 0.6 }];
  return withPage({ trial_id: 'trial_order', open: true, lead: 'Due modi di vedere lo stesso percorso.', order: ['Riscaldamento', 'A', 'Riscaldamento'], levels }, async (page) => {
    const text = async () => (await page.textContent('#title'))!;
    assert.equal(await page.isVisible('#versions'), false, 'l’ordine non si sceglie');
    assert.equal(await text(), 'Partita 1 di 3: Riscaldamento');
    assert.equal(await page.textContent('#lead'), 'Due modi di vedere lo stesso percorso.');
    await walkOff(page, 0.1);
    assert.match(await text(), /Partita 1 di 3/, 'lasciata a metà: si rifà');
    await page.waitForFunction(() => document.querySelector('#saved')!.textContent !== '', null, { polling: 50 });
    const [[, body]] = await saved(page) as [Saved];
    assert.deepEqual([body.label, body.gaze.tilt], ['Riscaldamento', 0.5]);
    await page.evaluate(() => localStorage.setItem('dreamforge:trial_order', '1'));
    await page.reload();
    await page.waitForFunction(() => !document.querySelector<HTMLButtonElement>('#play')!.disabled);
    assert.match(await text(), /Partita 2 di 3: A/, 'chi ricarica la pagina riprende da dove era');
    await page.evaluate(() => localStorage.setItem('dreamforge:trial_order', '3'));
    await page.reload();
    await page.waitForFunction(() => !document.querySelector<HTMLButtonElement>('#play')!.disabled);
    assert.match(await text(), /^Prova finita$/);
    assert.equal(await page.isVisible('#versions'), true, 'dopo si gioca liberamente');
  }, null, archive(null));
});

test('finita una partita della scaletta si passa alla prossima, con la sua inclinazione', () => {
  // La lanterna sta a due passi dalla partenza: basta camminare.
  const level = structuredClone(DEMO[0]!) as unknown as { level: Level };
  level.level.scene.entities.find(({ id }) => id === 'goal_01')!.transform.position = [2, 1.2, 0];
  const levels = [{ ...level, label: 'A', tilt: 0.4 }, { ...level, label: 'B', tilt: 0.7 }];
  return withPage({ trial_id: 'trial_walk', open: true, order: ['A', 'B'], levels }, async (page) => {
    const walk = async (from: number) => {
      await page.click('#play');
      await step(page, from);
      await page.keyboard.down('KeyW');
      for (let at = from + 0.05; at < from + 6; at += 0.05) if (await step(page, at) === 'menu') break;
      await page.keyboard.up('KeyW');
    };
    await walk(0.1);
    assert.match((await page.textContent('#lead'))!, /^A: 0,\d secondi.* Poi: Partita 2 di 2: B\.$/);
    await walk(10);
    assert.match((await page.textContent('#lead'))!, /^B: .*finita: grazie/);
    await page.waitForFunction(() => (globalThis as unknown as { saved: unknown[] }).saved.length === 2, null, { polling: 50 });
    assert.deepEqual((await saved(page)).map(([, { label, gaze, trial }]) => [label, gaze.tilt, trial]), [['A', 0.4, { trial_id: 'trial_walk', turn: 1 }], ['B', 0.7, { trial_id: 'trial_walk', turn: 2 }]]);
  }, null, archive(null));
});

/** Un decimo di secondo di suono, in un file WAV. */
const TONE = ((): string => {
  const samples = Int16Array.from({ length: 800 }, (_, index) => 8000 * Math.sin(index / 3));
  const header = Buffer.alloc(44);
  header.write('RIFF', 0); header.writeUInt32LE(36 + samples.byteLength, 4); header.write('WAVEfmt ', 8); header.writeUInt32LE(16, 16); header.writeUInt16LE(1, 20); header.writeUInt16LE(1, 22);
  header.writeUInt32LE(8000, 24); header.writeUInt32LE(16000, 28); header.writeUInt16LE(2, 32); header.writeUInt16LE(16, 34); header.write('data', 36); header.writeUInt32LE(samples.byteLength, 40);
  return Buffer.concat([header, Buffer.from(samples.buffer)]).toString('base64');
})();
const music = (page: Page) => page.evaluate(() => (globalThis as unknown as { dreamforge: { music(): string } }).dreamforge.music());

test('la musica parte e si ferma con il pulsante del suono, anche dal menu', () => withPage(null, async (page) => {
  assert.equal(await music(page), 'spenta');
  await page.click('#sound');
  await page.waitForFunction(() => (globalThis as unknown as { dreamforge: { music(): string } }).dreamforge.music() === 'accesa', null, { polling: 50, timeout: 10_000 });
  await page.click('#sound');
  assert.equal(await music(page), 'spenta');
  await page.click('#sound');
  assert.equal(await music(page), 'accesa', 'la seconda volta riparte subito');
}, TONE));

test('un gioco senza musica, o con un file rovinato, tiene gli effetti sonori', async () => {
  for (const file of [null, Buffer.from('non è un suono').toString('base64')]) {
    await withPage(null, async (page) => {
      await page.click('#sound');
      await page.waitForFunction(() => (globalThis as unknown as { dreamforge: { music(): string } }).dreamforge.music() === 'assente', null, { polling: 50, timeout: 10_000 });
      assert.equal(await page.getAttribute('#sound', 'aria-pressed'), 'true');
    }, file);
  }
});

test('dove c’è un archivio la partita ci finisce intera, e rigiocandola dà lo stesso risultato', () => withPage(null, async (page) => {
  await page.waitForSelector('#notice:not([hidden])');
  assert.match((await page.textContent('#notice'))!, /comandi, tempi, cadute, dove guardi e misura dello schermo/, 'chi gioca lo sa prima di cominciare');
  await walkOff(page, 0.1);
  await page.waitForFunction(() => document.querySelector('#saved')!.textContent !== '', null, { polling: 50 });
  assert.match((await page.textContent('#saved'))!, /Partita salvata/);
  assert.equal(await page.isVisible('#save'), false, 'il file non serve più');
  const [[path, body], ...others] = await saved(page) as [Saved, ...Saved[]];
  assert.equal(others.length, 0);
  assert.equal(path, `plays/${body.record.record_id}`);
  assert.deepEqual(body.screen, { width: 320, height: 200, touch: false });
  assert.equal(body.gaze.tilt, 0.475);
  assert.ok(body.gaze.looks.length > 0, 'senza sapere dove si guardava, una caduta non si spiega');
  const { level } = DEMO.at(-1) as unknown as { level: Level };
  const { problem, falls } = replayPlay(level, body.record);
  assert.equal(problem, null);
  assert.ok(falls.length > 0);
}, null, archive(null)));

test('se l’archivio rifiuta o non c’è, il gioco continua e resta il riepilogo da copiare', async () => {
  await withPage(null, async (page) => {
    await walkOff(page, 0.1);
    await page.waitForFunction(() => document.querySelector('#saved')!.textContent !== '', null, { polling: 50 });
    assert.match((await page.textContent('#saved'))!, /copia il riepilogo/i);
    assert.equal(await page.isVisible('#save'), true);
    assert.equal(await page.isVisible('#recap'), true);
  }, null, archive('quota_exceeded'));
  await withPage(null, async (page) => {
    await walkOff(page, 0.1);
    assert.equal(await page.isVisible('#notice'), false, 'niente archivio, niente avviso');
    assert.equal(await page.textContent('#saved'), '');
  });
});
