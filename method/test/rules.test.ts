import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { loadRules, NO_RULES } from '../rules.ts';

const folder = mkdtempSync(join(tmpdir(), 'regole-'));
after(() => rmSync(folder, { recursive: true, force: true }));
const write = (name: string, content: object): string => { const file = join(folder, name); writeFileSync(file, JSON.stringify(content)); return file; };
const rule = (id: string, over: object = {}) => ({ id, says: `Dice ${id}`, kind: 'guida', state: 'ipotesi', because: 'assaggio del lunedì', refuted_if: 'un secondo assaggio dice il contrario', ...over });
const KNOBS = ['minuti_di_riposo'];

test('un progetto eredita, aggiunge, corregge e spegne con un motivo', () => {
  write('mestiere.json', { name: 'Forni a legna', rules: [rule('riposo', { kind: 'manopola', knob: { name: 'minuti_di_riposo', value: 30 } }), rule('farina'), rule('acqua', { for: ['impastatore'] })] });
  const rules = loadRules(write('progetto.json', { name: 'Il forno', extends: ['mestiere.json'], off: [{ id: 'farina', because: 'qui si fa solo riso' }], rules: [rule('riposo', { kind: 'manopola', knob: { name: 'minuti_di_riposo', value: 90 } }), rule('sale')] }), KNOBS);
  assert.deepEqual(rules.list.map(({ id, from }) => [id, from]), [['riposo', 'Il forno'], ['acqua', 'Forni a legna'], ['sale', 'Il forno']]);
  assert.equal(rules.knob('minuti_di_riposo', 10), 90);
  assert.deepEqual(rules.guides('impastatore'), ['Dice acqua (ipotesi)', 'Dice sale (ipotesi)']);
  assert.deepEqual(rules.guides('fornaio'), ['Dice sale (ipotesi)']);
  assert.equal(NO_RULES.knob('minuti_di_riposo', 10), 10);
});

test('un vincolo confermato ferma chi peggiora, una guida non rispettata si segnala soltanto', () => {
  const rules = loadRules(write('limiti.json', { name: 'Il forno', rules: [
    rule('crosta', { kind: 'vincolo', state: 'confermata', limit: { measure: 'crosta_mm', max: 5 } }),
    rule('peso', { limit: { measure: 'peso_g', min: 400 } }),
  ] }), KNOBS);
  assert.deepEqual(rules.violations({ crosta_mm: 4, peso_g: 100 }), []);
  assert.deepEqual(rules.violations({ crosta_mm: 7, peso_g: 500 }), ['crosta: Dice crosta (crosta_mm 7, al massimo 5)']);
  assert.deepEqual(rules.violations({ crosta_mm: 7, peso_g: 500 }, { crosta_mm: 8, peso_g: 500 }), [], 'era già così, e sta migliorando');
  assert.equal(rules.violations({ crosta_mm: 9, peso_g: 500 }, { crosta_mm: 8, peso_g: 500 }).length, 1);
  assert.deepEqual(rules.unmet({ crosta_mm: 4, peso_g: 100 }), ['peso: Dice peso (peso_g 100, almeno 400)']);
  assert.throws(() => rules.violations({ peso_g: 500 }), /crosta: la misura crosta_mm non esiste.*peso_g/);
});

test('ciò che non regge non entra: ipotesi come vincoli, manopole inventate, regole senza smentita', () => {
  const refused = (name: string, content: object, why: RegExp) => assert.throws(() => loadRules(write(name, content), KNOBS), why);
  refused('a.json', { name: 'x', rules: [rule('fretta', { kind: 'vincolo', limit: { measure: 'm', max: 1 } })] }, /fretta: un’ipotesi non può essere un vincolo/);
  refused('b.json', { name: 'x', rules: [rule('esame', { kind: 'manopola', knob: { name: 'asticella', value: 1 } })] }, /esame: la manopola «asticella» non esiste.*minuti_di_riposo/);
  refused('c.json', { name: 'x', rules: [rule('dogma', { refuted_if: '' })] }, /dogma: manca `refuted_if`/);
  refused('d.json', { name: 'x', off: [{ id: 'fantasma', because: 'x' }], rules: [] }, /fantasma: non c’è niente da spegnere/);
  write('giro1.json', { name: 'x', extends: ['giro2.json'], rules: [] });
  refused('giro2.json', { name: 'y', extends: ['giro1.json'], rules: [] }, /si ereditano a vicenda/);
});

test('l’impronta cambia solo se cambia ciò che una regola fa', () => {
  const print = (over: object) => loadRules(write('impronta.json', { name: 'x', rules: [rule('riposo', { kind: 'manopola', knob: { name: 'minuti_di_riposo', value: 30 }, ...over })] }), KNOBS).fingerprint;
  assert.equal(print({ because: 'un altro motivo' }), print({}));
  assert.notEqual(print({ knob: { name: 'minuti_di_riposo', value: 31 } }), print({}));
  assert.equal(NO_RULES.fingerprint, 'nessuna');
});
