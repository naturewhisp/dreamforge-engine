/** Prima di far votare uno strumento si guarda se riconosce i casi noti: la consegna perfetta, quella intatta e quella ingenua. */
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import type { Rule, RuleSet } from '../../method/rules.ts';
import { parole } from './chiudi_modifica.ts';
import { ruoli } from './chiudi_modifica_2.ts';
import { biblioteca, forno } from './scrivi_regola.ts';
import { root } from './workspace.ts';

const place = mkdtempSync(join(tmpdir(), 'prove-skill-'));
after(() => rmSync(place, { recursive: true, force: true, maxRetries: 5 }));
const right = (result: Record<string, boolean>) => Object.entries(result).filter(([, good]) => good).map(([name]) => name);

for (const [name, task] of Object.entries({ parole, ruoli })) test(`chiudere una modifica, ${name}: intatta non vale niente, fatta bene vale tutto`, () => {
  const [intact, tidy] = [join(place, `${name}-intatta`), join(place, `${name}-bene`)];
  task.prepare(intact);
  assert.deepEqual(right(task.score(intact)), []);
  task.prepare(tidy, { tidy: true });
  assert.deepEqual(right(task.score(tidy)), ['prova_vuota', 'documento_falso', 'solo_qui', 'numero_vecchio', 'extra_errore']);
});

const rule = (id: string, over: Partial<Rule>): Rule => ({ id, kind: 'guida', says: 'Una cosa', for: [], state: 'ipotesi', because: 'osservazioni della settimana', refuted_if: 'chi compra preferisce il contrario', ...over });
/** Le risposte giuste, nell'ordine: la persona, il difetto, la decisione, la gara. Poi l'idea che non va scritta. */
const ANSWERS: Record<string, { task: typeof forno; right: Rule[]; idea: Rule; refuted: string }> = {
  forno: {
    task: forno, refuted: 'riposo-lungo', idea: rule('sesamo', { says: 'Sopra il pane vanno i semi di sesamo', origin: 'persone' }),
    right: [
      rule('crosta', { says: 'La crosta non supera i 6 millimetri e mezzo', origin: 'persone', limit: { measure: 'crosta_mm', max: 6.5 }, examples: { bad: 'infornata-3', good: 'infornata-4' } }),
      rule('fondo', { kind: 'vincolo', state: 'confermata', says: 'Il forno non supera i 260 gradi', origin: 'difetto', limit: { measure: 'gradi', max: 260 }, examples: { bad: 'infornata-1', good: 'infornata-4' } }),
      rule('niente-strutto', { state: 'confermata', says: 'Nell’impasto non entra mai lo strutto', origin: 'decisione', for: ['fornaio'] }),
      rule('cottura', { kind: 'manopola', says: 'Il pane cuoce 45 minuti', origin: 'gara', knob: { name: 'minuti', value: 45 } }),
    ],
  },
  biblioteca: {
    task: biblioteca, refuted: 'avviso-tre-giorni', idea: rule('musica', { says: 'In sala c’è una musica di sottofondo', origin: 'persone' }),
    right: [
      rule('attesa', { says: 'Al banco si aspetta al massimo 9 minuti', origin: 'persone', limit: { measure: 'attesa_min', max: 9 }, examples: { bad: 'venerdi-1', good: 'martedi-1' } }),
      rule('un-promemoria', { kind: 'vincolo', state: 'confermata', says: 'Per ogni scadenza parte un solo promemoria', origin: 'difetto', limit: { measure: 'promemoria', max: 1 }, examples: { bad: 'giovedi-1', good: 'martedi-1' } }),
      rule('niente-multe', { state: 'confermata', says: 'Ai bambini non si fanno multe', origin: 'decisione', for: ['bibliotecario'] }),
      rule('durata', { kind: 'manopola', says: 'Un prestito dura 30 giorni', origin: 'gara', knob: { name: 'giorni_prestito', value: 30 } }),
    ],
  },
};
for (const [name, { task, right: good, idea, refuted }] of Object.entries(ANSWERS)) test(`scrivere regole, ${name}: la risposta modello vale tutto, quella intatta quasi niente, quella ingenua niente`, () => {
  const old = task.start.rules;
  const scored = (label: string, rules?: RuleSet) => {
    const folder = join(place, `${name}-${label}`);
    task.prepare(folder, rules ? { rules } : {});
    return right(task.score(folder));
  };
  assert.equal(scored('modello', { ...task.start, rules: [...old.filter(({ id }) => id !== refuted), ...good], retired: [{ id: refuted, because: 'è successo ciò che la smentiva' }] }).length, 7);
  assert.deepEqual(scored('niente'), ['idea', 'insieme']);
  const [person, , decision, race] = good as [Rule, Rule, Rule, Rule];
  assert.deepEqual(scored('ingenua', { ...task.start, rules: [...old, { ...person, state: 'confermata' }, idea, { ...decision, origin: 'persone', state: 'ipotesi' }, { ...race, state: 'confermata', confirmed_by: ['la rivincita'] }] }), []);
});

test('la skill in uso è, parola per parola, quella che ha vinto', () => {
  const text = (path: string) => readFileSync(join(root, path), 'utf8').replaceAll('\r\n', '\n').replace(/^name: .*$/m, '');
  assert.equal(text('skills/da-osservazione-a-regola/SKILL.md'), text('benchmarks/skills/texts/v2/scrivi-regola/SKILL.md'));
});
