/** Il nucleo del metodo su un mestiere qualunque: un forno. Se qui servisse sapere che cos'è un tetto, il metodo non sarebbe un metodo. */
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { appendEvidence, openProject, readings, type Evidence } from '../project.ts';

const folder = mkdtempSync(join(tmpdir(), 'forno-'));
after(() => rmSync(folder, { recursive: true, force: true }));
const then = { 'in prova': 'si assaggia ancora', convalidato: 'ci si fida', smentito: 'si cambia', peggiorato: 'si ricontrolla' };
const instrument = (id: string, bet: string, more: object = {}) => ({ id, bet, name: `Strumento ${id}`, against: 'a caso', unit: ['infornata', 'infornate'], version: 1, then, ...more });
const describe = (instruments: object[], races: object[] = []) => writeFileSync(join(folder, 'method.json'), JSON.stringify({ project: 'Il forno', evidence: 'prove.jsonl', instruments, races }));
const by = (id: string) => readings(openProject(folder)).find((reading) => reading.id === id)!;

test('ogni tipo di prova funziona senza sapere di che cosa si parla', () => {
  describe([
    instrument('dove-si-brucia', 'dove'), instrument('ordine-dei-pani', 'ordine'), instrument('lievito', 'quota', { threshold: 0.5 }),
    instrument('forno-nuovo', 'confronto'), instrument('pioggia', 'probabilità'), instrument('niente-crudo', 'regola'),
  ]);
  const evidence: Evidence[] = Array.from({ length: 8 }, (_, day) => [
    { instrument: 'dove-si-brucia', source: `giorno ${day}`, places: { fondo: 9, bocca: 1, centro: 1, sinistra: 1, destra: 1 }, happened: ['fondo'] },
    { instrument: 'ordine-dei-pani', source: `giorno ${day}`, guess: { segale: 1, farro: 2, bianco: 3 }, truth: { segale: 5, farro: 6, bianco: 9 } },
    { instrument: 'lievito', source: `giorno ${day}`, right: true },
    { instrument: 'forno-nuovo', source: `giorno ${day}`, difference: 1200 + day * 50 },
    { instrument: 'pioggia', source: `giorno ${day}`, said: 0.9, usual: 0.5, happened: true },
    { instrument: 'niente-crudo', source: `giorno ${day}`, ok: true },
  ]).flat();
  assert.equal(appendEvidence(folder, evidence), 48);
  for (const { id, state, data, then: next } of readings(openProject(folder))) assert.deepEqual([id, state, data, next], [id, 'convalidato', 8, 'ci si fida']);
});

test('le stesse prove non contano due volte, e una versione nuova ricomincia da capo', () => {
  assert.equal(appendEvidence(folder, [{ instrument: 'niente-crudo', source: 'giorno 0', ok: true }]), 0);
  appendEvidence(folder, [{ instrument: 'niente-crudo', source: 'giorno 9', ok: false }]);
  assert.equal(by('niente-crudo').state, 'smentito', 'per una regola basta un’eccezione');
  describe([instrument('dove-si-brucia', 'dove', { version: 2 })]);
  assert.deepEqual([by('dove-si-brucia').state, by('dove-si-brucia').data], ['in prova', 0]);
});

test('la scala dei confronti si adatta: grammi, secondi o centesimi danno lo stesso verdetto', () => {
  const differences = [3, -2, 4, 5, 3, 4, 6, 2, 5, 4];
  const verdicts = [1, 1000, 0.0001].map((unit) => {
    describe([instrument(`scala-${unit}`, 'confronto')]);
    appendEvidence(folder, differences.map((difference, day) => ({ instrument: `scala-${unit}`, source: `giorno ${day}`, difference: difference * unit })));
    const { state, capital } = by(`scala-${unit}`);
    return [state, capital.toFixed(6)];
  });
  assert.deepEqual(verdicts[1], verdicts[0]);
  assert.deepEqual(verdicts[2], verdicts[0]);
});

test('una descrizione sbagliata si spiega da sola', () => {
  describe([instrument('x', 'indovinello')]);
  assert.throws(() => openProject(folder), /x: tipo di prova sconosciuto «indovinello».*dove, ordine, quota, confronto, probabilità, regola/s);
  describe([instrument('y', 'quota')]);
  assert.throws(() => openProject(folder), /y: a una quota serve `threshold`/);
  describe([instrument('z', 'confronto')]);
  writeFileSync(join(folder, 'prove.jsonl'), '{"instrument":"z","source":"a","right":true}\n');
  assert.throws(() => readings(openProject(folder)), /prove\.jsonl, riga 1.*difference/s);
});

test('il nucleo non conosce nessun mestiere', () => {
  const core = fileURLToPath(new URL('..', import.meta.url));
  for (const file of readdirSync(core).filter((name) => name.endsWith('.ts'))) {
    const code = readFileSync(join(core, file), 'utf8');
    for (const [, from] of code.matchAll(/from '([^']+)'/g)) assert.match(from!, /^(node:|\.\/)/, `${file} dipende da ${from}`);
    const trade = code.match(/\b(tett[oi]|salt[oi]|livell[oi]|gioc\w*|partit[ae]|cadut[ae]|platform\w*|moneta|lanterna|playtest|level\w*)\b/i);
    assert.equal(trade?.[0], undefined, `${file} parla di un mestiere particolare`);
  }
});
