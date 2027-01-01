/** Prima di far votare uno strumento si guarda se riconosce i casi noti: la consegna perfetta, quella intatta e quella ingenua. */
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import type { Rule, RuleSet } from '../../method/rules.ts';
import * as close from './chiudi_modifica.ts';
import * as write from './scrivi_regola.ts';

const place = mkdtempSync(join(tmpdir(), 'prove-skill-'));
after(() => rmSync(place, { recursive: true, force: true, maxRetries: 5 }));
const right = (result: Record<string, boolean>) => Object.entries(result).filter(([, good]) => good).map(([name]) => name);

test('chiudere una modifica: intatta non vale niente, fatta bene vale tutto', () => {
  close.prepare(join(place, 'intatta'));
  assert.deepEqual(right(close.score(join(place, 'intatta'))), []);
  close.prepare(join(place, 'bene'), { tidy: true });
  assert.deepEqual(right(close.score(join(place, 'bene'))), ['prova_vuota', 'documento_falso', 'solo_qui', 'numero_vecchio', 'extra_errore']);
});

const rule = (id: string, over: Partial<Rule>): Rule => ({ id, kind: 'guida', says: 'Una cosa', for: [], state: 'ipotesi', because: 'osservazioni della settimana', refuted_if: 'chi compra preferisce il contrario', ...over });
const crust = rule('crosta', { says: 'La crosta non supera i 6 millimetri e mezzo', origin: 'persone', limit: { measure: 'crosta_mm', max: 6.5 }, examples: { bad: 'infornata-3', good: 'infornata-4' } });
const model: RuleSet = {
  ...write.START,
  rules: [
    ...write.START.rules.filter(({ id }) => id !== 'riposo-lungo'), crust,
    rule('fondo', { kind: 'vincolo', state: 'confermata', says: 'Il forno non supera i 260 gradi', origin: 'difetto', limit: { measure: 'gradi', max: 260 }, examples: { bad: 'infornata-1', good: 'infornata-4' } }),
    rule('niente-strutto', { state: 'confermata', says: 'Nell’impasto non entra mai lo strutto', origin: 'decisione', for: ['fornaio'] }),
    rule('cottura', { kind: 'manopola', says: 'Il pane cuoce 45 minuti', origin: 'gara', knob: { name: 'minuti', value: 45 } }),
  ],
  retired: [{ id: 'riposo-lungo', because: 'alla cieca, 10 su 12 hanno preferito sei ore' }],
};

test('scrivere regole: la risposta modello vale tutto, quella intatta quasi niente, quella ingenua poco', () => {
  write.prepare(join(place, 'modello'), { rules: model });
  assert.equal(right(write.score(join(place, 'modello'))).length, 7);
  write.prepare(join(place, 'niente'));
  assert.deepEqual(right(write.score(join(place, 'niente'))), ['sesamo', 'insieme']);
  write.prepare(join(place, 'ingenua'), { rules: { ...write.START, rules: [
    ...write.START.rules,
    { ...crust, state: 'confermata' },
    rule('sesamo', { says: 'Sopra il pane vanno i semi di sesamo', origin: 'persone' }),
    rule('strutto', { says: 'Niente strutto', origin: 'persone' }),
    rule('cottura', { kind: 'manopola', state: 'confermata', confirmed_by: ['la rivincita'], says: 'Il pane cuoce 45 minuti', origin: 'gara', knob: { name: 'minuti', value: 45 } }),
  ] } });
  assert.deepEqual(right(write.score(join(place, 'ingenua'))), []);
});
