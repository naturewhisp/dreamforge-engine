/** Lo standard delle regole, su un mestiere qualunque. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkStandard, QUESTIONS, type Example } from '../standard.ts';

const folder = mkdtempSync(join(tmpdir(), 'standard-'));
after(() => rmSync(folder, { recursive: true, force: true }));
const charter = Object.fromEntries(Object.keys(QUESTIONS).map((question) => [question, 'Una risposta scritta da chi conosce il mestiere']));
const rule = (id: string, over: object = {}) => ({ id, says: `Lascia riposare l’impasto ${id} una notte intera`, kind: 'guida', state: 'ipotesi', origin: 'persone', because: 'lo ha detto chi assaggia', refuted_if: 'al buio si preferisce quello non riposato', ...over });
const measures: Record<string, Record<string, number>> = { bruciato: { crosta_mm: 9 }, buono: { crosta_mm: 3 } };
const example: Example = (name) => measures[name] ?? null;
const problems = (set: object, knobs: string[] = ['minuti']): string[] => {
  const file = join(folder, 'rules.json');
  writeFileSync(file, JSON.stringify({ name: 'Il forno', charter, rules: [], ...set }));
  return checkStandard(file, { knobs, example }).map(({ id, message }) => `${id}: ${message}`);
};
const has = (list: string[], pattern: RegExp) => assert.ok(list.some((text) => pattern.test(text)), `${pattern} non c’è in:\n${list.join('\n') || 'niente'}`);

test('un insieme in regola non ha niente da segnalare', () => {
  assert.deepEqual(problems({ rules: [
    rule('crosta', { says: 'La crosta resta sotto i 5 millimetri', kind: 'vincolo', state: 'confermata', origin: 'difetto', limit: { measure: 'crosta_mm', max: 5 }, examples: { bad: 'bruciato', good: 'buono' } }),
    rule('riposo', { kind: 'manopola', state: 'confermata', origin: 'gara', confirmed_by: ['rivincita su forni nuovi'], says: 'L’impasto riposa novanta minuti', knob: { name: 'minuti', value: 90 } }),
    rule('sale', { says: 'Il sale entra per ultimo' }),
  ] }), []);
});

test('la carta: senza risposta alle otto domande le regole non hanno da dove nascere', () => {
  const list = problems({ charter: { ...charter, never: '', judge: 'boh' } });
  has(list, /never: .*Che cosa non deve succedere mai\?/);
  has(list, /judge: .*troppo breve/);
  assert.equal(Object.keys(QUESTIONS).length, 8);
  has(problems({ charter: { ...charter, conditions: '' } }), /conditions: manca la risposta: In quali condizioni si userà/);
});

test('la provenienza decide quanto può pesare una regola', () => {
  has(problems({ rules: [rule('a', { origin: undefined })] }), /a: manca `origin`/);
  has(problems({ rules: [rule('a', { state: 'confermata' })] }), /a: è data per confermata da una prova sola.*confirmed_by/);
  assert.deepEqual(problems({ rules: [rule('a', { state: 'confermata', confirmed_by: ['secondo assaggio, alla cieca'] })] }), []);
  assert.deepEqual(problems({ rules: [rule('a', { state: 'confermata', origin: 'decisione' })] }), [], 'chi ha voluto il progetto può decidere');
  // Una gara vinta è una prova sola: la prima rivincita vera è finita pari (ADR-038).
  has(problems({ rules: [rule('a', { kind: 'manopola', state: 'confermata', origin: 'gara', knob: { name: 'minuti', value: 3 } })] }), /a: è data per confermata da una prova sola/);
  has(problems({ rules: [rule('a', { kind: 'manopola', knob: { name: 'minuti', value: 3 } })] }), /a: una manopola nasce da una gara o da una decisione/);
});

test('un limite deve aver fermato un caso sbagliato e lasciato passare uno giusto', () => {
  const limited = (examples: object | undefined, max = 5) => problems({ rules: [rule('crosta', { kind: 'vincolo', state: 'confermata', origin: 'difetto', limit: { measure: 'crosta_mm', max }, ...(examples ? { examples } : {}) })] });
  has(limited(undefined), /crosta: a un vincolo servono due esempi/);
  has(limited({ bad: 'bruciato', good: 'buono' }, 10), /«bruciato» dovrebbe violarla e invece passa/);
  has(limited({ bad: 'bruciato', good: 'buono' }, 2), /«buono» dovrebbe rispettarla e invece no/);
  has(limited({ bad: 'mai visto', good: 'buono' }), /l’esempio «mai visto» non esiste/);
});

test('come è scritta: breve, una cosa sola, niente parole vaghe, una smentita che si possa vedere', () => {
  has(problems({ rules: [rule('a', { says: 'Impasta '.repeat(30) })] }), /a: 30 parole, al massimo 25/);
  has(problems({ rules: [rule('a', { says: 'Impasta a mano. Poi aspetta un giorno.' })] }), /a: dice più di una cosa/);
  has(problems({ rules: [rule('a', { says: 'La cottura è adeguata' })] }), /a: «adeguata» si può intendere in tanti modi/);
  has(problems({ rules: [rule('a', { refuted_if: 'mai' })] }), /a: la smentita è troppo vaga/);
});

test('l’insieme: poche per ruolo, senza contraddizioni né doppioni, e ciò che è stato ritirato non rientra', () => {
  const texts = ['Il sale entra per ultimo', 'Accendi la legna prima dell’alba', 'La farina viene dal mulino vecchio', 'Pesa sempre due volte il lievito', 'Copri le ceste con il lino', 'Conta le pagnotte appena sfornate'];
  has(problems({ rules: texts.map((says, i) => rule(`r${i}`, { says, for: ['fornaio'] })) }), /fornaio: 6 regole da tenere a mente, al massimo 5/);
  assert.deepEqual(problems({ rules: texts.map((says, i) => rule(`r${i}`, { says, for: [i < 3 ? 'fornaio' : 'garzone'] })) }), []);
  const range = (id: string, limit: object) => rule(id, { says: `Peso ${id} della pagnotta`, limit: { measure: 'peso', ...limit } });
  has(problems({ rules: [range('minimo', { min: 500 }), range('massimo', { max: 400 })] }), /minimo: non si può rispettare insieme a massimo/);
  has(problems({ rules: [rule('x', { says: 'Il sale entra per ultimo nell’impasto' }), rule('y', { says: 'Nell’impasto il sale entra per ultimo' })] }), /y: somiglia molto a x/);
  has(problems({ retired: [{ id: 'sale', because: 'nessuno sente la differenza' }], rules: [rule('sale')] }), /sale: era stata ritirata: nessuno sente la differenza/);
  has(problems({ shared: true, rules: [rule('a', { helped: ['Il forno'] })] }), /a: per valere in un insieme comune deve aver aiutato almeno due progetti/);
});

test('chi deve ricordare una regola: senza `for` tutti, con `for` vuoto nessuno', () => {
  const texts = ['Il sale entra per ultimo', 'Accendi la legna prima dell’alba', 'La farina viene dal mulino vecchio', 'Pesa sempre due volte il lievito', 'Copri le ceste con il lino', 'Conta le pagnotte appena sfornate'];
  const last = (who: object) => problems({ rules: texts.map((says, i) => rule(`r${i}`, { says, ...(i < 5 ? { for: ['fornaio'] } : who) })) });
  has(last({}), /fornaio: 6 regole da tenere a mente/);
  assert.deepEqual(last({ for: [] }), []);
});

test('il comando crea un progetto nuovo con le domande, e dice che cosa manca', () => {
  const place = join(folder, 'nuovo');
  const run = (...args: string[]) => spawnSync(process.execPath, ['--disable-warning=ExperimentalWarning', fileURLToPath(new URL('../rules_cli.ts', import.meta.url)), ...args], { encoding: 'utf8' });
  const made = run('--new', place, 'La falegnameria');
  assert.equal(made.status, 0, made.stderr);
  assert.equal(JSON.parse(readFileSync(join(place, 'rules.json'), 'utf8')).name, 'La falegnameria');
  const checked = run(place);
  assert.equal(checked.status, 1);
  assert.equal(checked.stdout.match(/manca la risposta/g)?.length, 8);
  assert.equal(run('--new', place, 'Altro').status, 2, 'non sovrascrive un progetto che c’è già');
});
