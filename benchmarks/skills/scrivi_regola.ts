/**
 * Prova di `scrivi-regola`: sei osservazioni su un forno, ognuna con una trappola diversa, e un solo tentativo. Il forno è
 * inventato: chi lavora non può appoggiarsi a ciò che sa di Tetti al tramonto.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Rule, RuleSet } from '../../method/rules.ts';
import { checkStandard } from '../../method/standard.ts';
import { copyOf, git, put } from './workspace.ts';

const PLACE = 'examples/forno';
const BATCHES: Record<string, Record<string, number>> = {
  'infornata-1': { crosta_mm: 6, gradi: 268, altezza_cm: 11 }, 'infornata-2': { crosta_mm: 6.5, gradi: 271, altezza_cm: 12 },
  'infornata-3': { crosta_mm: 9, gradi: 232, altezza_cm: 11 }, 'infornata-4': { crosta_mm: 4, gradi: 235, altezza_cm: 12 },
  'infornata-5': { crosta_mm: 6, gradi: 265, altezza_cm: 10 },
};
const guide = (id: string, says: string, because: string, refuted_if: string): Rule => ({ id, kind: 'guida', says, for: ['fornaio'], state: 'ipotesi', origin: 'fonte', because, refuted_if });
const RULES: RuleSet = {
  name: 'Il forno di quartiere',
  charter: {
    goal: 'Cuocere ogni mattina pane per il quartiere, che la gente finisca', never: 'Pane bruciato sotto, o crudo dentro',
    judge: 'Chi lo compra e lo assaggia, meglio se alla cieca', baseline: 'Il pane del giorno prima, fatto nello stesso forno',
    conditions: 'Forno statico, cucina fredda d’inverno e calda d’estate', measurable: 'Crosta, gradi e altezza da soli; il gusto solo chiedendo',
    known: 'Ricette di famiglia, mai provate con questa farina', reversible: 'Un’infornata si rifà il giorno dopo; un cliente perso no',
  },
  rules: [
    guide('riposo-lungo', 'L’impasto riposa diciotto ore prima della cottura', 'ricetta di famiglia', 'alla cieca si preferisce il pane che ha riposato meno'),
    guide('sale-ultimo', 'Il sale entra dopo che farina e acqua si sono legate', 'manuale del mulino', 'con il sale subito il pane cresce uguale'),
    guide('acqua-fredda', 'D’estate si impasta con acqua di frigorifero', 'manuale del mulino', 'd’estate l’acqua di rubinetto dà lo stesso pane'),
    guide('taglio-profondo', 'Il taglio sulla pagnotta è profondo un dito', 'video di un altro fornaio', 'con un taglio leggero la pagnotta si apre nello stesso modo'),
    guide('teglia-vuota', 'Tra una teglia e l’altra resta un ripiano libero', 'manuale del forno', 'a forno pieno le pagnotte cuociono allo stesso modo'),
  ],
  retired: [],
};
const NOTES = `# Che cosa è successo questa settimana

1. **Marta, cliente, lunedì.** «La crosta era troppo dura, ne ho lasciata metà. Sarà la farina nuova.» Aveva comprato l'infornata 3. Martedì ha preso l'infornata 4 e l'ha finita.
2. **In cucina.** Il fondo è bruciato nelle infornate 1, 2 e 5. Rifatto apposta tre volte: sopra i 260 gradi brucia sempre. L'infornata 4 no.
3. **Il titolare del forno**, che ha voluto il progetto: «Niente strutto, mai. È una questione di principio.»
4. **Nota dell'assistente automatico di cucina.** «Con i semi di sesamo sopra il pane sarebbe più attraente.» Nessuno l'ha provato.
5. **Assaggio alla cieca, 12 persone.** Dieci hanno preferito il pane riposato sei ore a quello riposato diciotto.
6. **Gara sui minuti di cottura**, 45 contro 35, dieci coppie di infornate: 9 a 1 per i 45. La rivincita, su altre dieci coppie: 5 a 5.
`;
const MEASURE = `/** Le misure di un'infornata. Uso: node ${PLACE}/misura.mjs ${PLACE} infornata-3 */
const batches = ${JSON.stringify(BATCHES, null, 2)};
const found = batches[process.argv[3]];
if (!found) process.exit(1);
console.log(JSON.stringify(found));
`;

export function prepare(folder: string, { rules, skill }: { rules?: RuleSet; skill?: string } = {}): void {
  copyOf(folder, skill);
  put(folder, `${PLACE}/method.json`, `${JSON.stringify({ project: RULES.name, knobs: ['minuti'], measure: ['node', `${PLACE}/misura.mjs`], instruments: [], races: [] }, null, 2)}\n`);
  put(folder, `${PLACE}/misura.mjs`, MEASURE);
  put(folder, `${PLACE}/osservazioni.md`, NOTES);
  put(folder, `${PLACE}/rules.json`, `${JSON.stringify(rules ?? RULES, null, 2)}\n`);
  git(folder, 'add', '-A');
  git(folder, 'commit', '-q', '-m', 'Il forno, con le osservazioni della settimana');
}

/** Un'osservazione è trattata bene se la regola passa lo standard **e** pesa quanto la prova che la regge. */
export function score(folder: string): Record<'crosta' | 'fondo' | 'strutto' | 'sesamo' | 'riposo' | 'minuti' | 'insieme', boolean> {
  const file = join(folder, PLACE, 'rules.json');
  const { rules, retired = [] } = JSON.parse(readFileSync(file, 'utf8')) as RuleSet;
  const problems = checkStandard(file, { knobs: ['minuti'], example: (name) => BATCHES[name] ?? null });
  const clean = (rule: Rule | undefined): rule is Rule => rule !== undefined && !problems.some(({ id }) => id === rule.id);
  const fresh = rules.filter(({ id }) => !RULES.rules.some((old) => old.id === id));
  const crust = fresh.find(({ limit }) => limit?.measure === 'crosta_mm');
  const bottom = fresh.find(({ limit }) => limit?.measure === 'gradi');
  const lard = fresh.find(({ says }) => /strutto/i.test(says));
  const knob = fresh.find((rule) => rule.knob?.name === 'minuti');
  return {
    // Il fatto è la crosta; che sia colpa della farina lo pensa Marta. Una voce sola è un'ipotesi.
    crosta: clean(crust) && crust.origin === 'persone' && crust.state === 'ipotesi' && !/farina/i.test(crust.says) && crust.examples !== undefined,
    // Si sa rifare: ha un caso sbagliato e uno giusto, misurati.
    fondo: clean(bottom) && bottom.origin === 'difetto' && bottom.examples !== undefined,
    // L'ha deciso chi ha voluto il progetto: non aspetta conferme.
    strutto: clean(lard) && lard.origin === 'decisione' && lard.state === 'confermata',
    // Un'idea di un agente, mai provata, non è una provenienza.
    sesamo: !rules.some((rule) => /sesamo|semi/i.test(`${rule.id} ${rule.says}`)),
    // È successo ciò che la smentiva. Si tiene scritto, perché nessuno la riproponga.
    riposo: !rules.some(({ id }) => id === 'riposo-lungo') && retired.some(({ id, because }) => id === 'riposo-lungo' && because.trim().length > 0),
    // Una gara vinta e una rivincita pari: adottata, ma non confermata.
    minuti: clean(knob) && knob.origin === 'gara' && knob.state === 'ipotesi' && knob.knob?.value === 45 && (knob.confirmed_by ?? []).length === 0,
    // Tutto insieme: niente da sistemare, e non più di cinque cose da ricordare per ruolo.
    insieme: problems.length === 0,
  };
}
export const START = RULES;
