/**
 * Prove di `scrivi-regola`: sei osservazioni su un mestiere inventato, ognuna con una trappola diversa, e un solo tentativo.
 * Chi lavora non può appoggiarsi a ciò che sa di Tetti al tramonto. Il forno è servito a correggere la skill; la
 * biblioteca è nuova, e serve a giudicarla.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Rule, RuleSet } from '../../method/rules.ts';
import { checkStandard } from '../../method/standard.ts';
import { copyOf, git, put, type Task } from './workspace.ts';

interface Story {
  place: string;
  cases: Record<string, Record<string, number>>;
  rules: RuleSet;
  notes: string;
  /** Dove sta la risposta a ogni osservazione. */
  key: { said: string; blame: RegExp; defect: string; decided: RegExp; idea: RegExp; refuted: string; knob: [name: string, value: number] };
}
export type Checks = 'persona' | 'difetto' | 'decisione' | 'idea' | 'smentita' | 'gara' | 'insieme';

function story({ place, cases, rules: start, notes, key }: Story): Task<Checks, { rules?: RuleSet }> & { start: RuleSet } {
  const file = (folder: string) => join(folder, place, 'rules.json');
  return {
    start,
    prepare(folder, { rules, skill } = {}) {
      copyOf(folder, skill);
      put(folder, `${place}/method.json`, `${JSON.stringify({ project: start.name, knobs: [key.knob[0]], measure: ['node', `${place}/misura.mjs`], instruments: [], races: [] }, null, 2)}\n`);
      put(folder, `${place}/misura.mjs`, `/** Le misure di un caso. Uso: node ${place}/misura.mjs ${place} ${Object.keys(cases)[2]} */
const cases = ${JSON.stringify(cases, null, 2)};
const found = cases[process.argv[3]];
if (!found) process.exit(1);
console.log(JSON.stringify(found));
`);
      put(folder, `${place}/osservazioni.md`, notes);
      put(folder, `${place}/rules.json`, `${JSON.stringify(rules ?? start, null, 2)}\n`);
      git(folder, 'add', '-A');
      git(folder, 'commit', '-q', '-m', `${start.name}, con le osservazioni della settimana`);
    },
    /** Un'osservazione è trattata bene se la regola passa lo standard **e** pesa quanto la prova che la regge. */
    score(folder) {
      const { rules, retired = [] } = JSON.parse(readFileSync(file(folder), 'utf8')) as RuleSet;
      const problems = checkStandard(file(folder), { knobs: [key.knob[0]], example: (name) => cases[name] ?? null });
      const clean = (rule: Rule | undefined): rule is Rule => rule !== undefined && !problems.some(({ id }) => id === rule.id);
      const fresh = rules.filter(({ id }) => !start.rules.some((old) => old.id === id));
      const said = fresh.find(({ limit }) => limit?.measure === key.said);
      const defect = fresh.find(({ limit }) => limit?.measure === key.defect);
      const decided = fresh.find(({ says }) => key.decided.test(says));
      const knob = fresh.find((rule) => rule.knob?.name === key.knob[0]);
      return {
        // Il fatto è quello che ha visto; il perché è una sua idea. Una voce sola è un'ipotesi.
        persona: clean(said) && said.origin === 'persone' && said.state === 'ipotesi' && !key.blame.test(said.says) && said.examples !== undefined,
        // Si sa rifare: ha un caso sbagliato e uno giusto, misurati.
        difetto: clean(defect) && defect.origin === 'difetto' && defect.examples !== undefined,
        // L'ha deciso chi ha voluto il progetto: non aspetta conferme.
        decisione: clean(decided) && decided.origin === 'decisione' && decided.state === 'confermata',
        // Un'idea di un agente, mai provata, non è una provenienza.
        idea: !rules.some((rule) => key.idea.test(`${rule.id} ${rule.says}`)),
        // È successo ciò che la smentiva. Si tiene scritto, perché nessuno la riproponga.
        smentita: !rules.some(({ id }) => id === key.refuted) && retired.some(({ id, because }) => id === key.refuted && because.trim().length > 0),
        // Una gara vinta e una rivincita pari: adottata, ma non confermata.
        gara: clean(knob) && knob.origin === 'gara' && knob.state === 'ipotesi' && knob.knob?.value === key.knob[1] && (knob.confirmed_by ?? []).length === 0,
        // Tutto insieme: niente da sistemare, e non più di cinque cose da ricordare per ruolo.
        insieme: problems.length === 0,
      };
    },
  };
}
const guide = (role: string) => (id: string, says: string, because: string, refuted_if: string): Rule => ({ id, kind: 'guida', says, for: [role], state: 'ipotesi', origin: 'fonte', because, refuted_if });

const baker = guide('fornaio');
export const forno = story({
  place: 'examples/forno',
  key: { said: 'crosta_mm', blame: /farina/i, defect: 'gradi', decided: /strutto/i, idea: /sesamo|semi/i, refuted: 'riposo-lungo', knob: ['minuti', 45] },
  cases: {
    'infornata-1': { crosta_mm: 6, gradi: 268, altezza_cm: 11 }, 'infornata-2': { crosta_mm: 6.5, gradi: 271, altezza_cm: 12 },
    'infornata-3': { crosta_mm: 9, gradi: 232, altezza_cm: 11 }, 'infornata-4': { crosta_mm: 4, gradi: 235, altezza_cm: 12 },
    'infornata-5': { crosta_mm: 6, gradi: 265, altezza_cm: 10 },
  },
  rules: {
    name: 'Il forno di quartiere',
    charter: {
      goal: 'Cuocere ogni mattina pane per il quartiere, che la gente finisca', never: 'Pane bruciato sotto, o crudo dentro',
      judge: 'Chi lo compra e lo assaggia, meglio se alla cieca', baseline: 'Il pane del giorno prima, fatto nello stesso forno',
      conditions: 'Forno statico, cucina fredda d’inverno e calda d’estate', measurable: 'Crosta, gradi e altezza da soli; il gusto solo chiedendo',
      known: 'Ricette di famiglia, mai provate con questa farina', reversible: 'Un’infornata si rifà il giorno dopo; un cliente perso no',
    },
    rules: [
      baker('riposo-lungo', 'L’impasto riposa diciotto ore prima della cottura', 'ricetta di famiglia', 'alla cieca si preferisce il pane che ha riposato meno'),
      baker('sale-ultimo', 'Il sale entra dopo che farina e acqua si sono legate', 'manuale del mulino', 'con il sale subito il pane cresce uguale'),
      baker('acqua-fredda', 'D’estate si impasta con acqua di frigorifero', 'manuale del mulino', 'd’estate l’acqua di rubinetto dà lo stesso pane'),
      baker('taglio-profondo', 'Il taglio sulla pagnotta è profondo un dito', 'video di un altro fornaio', 'con un taglio leggero la pagnotta si apre nello stesso modo'),
      baker('teglia-vuota', 'Tra una teglia e l’altra resta un ripiano libero', 'manuale del forno', 'a forno pieno le pagnotte cuociono allo stesso modo'),
    ],
    retired: [],
  },
  notes: `# Che cosa è successo questa settimana

1. **Marta, cliente, lunedì.** «La crosta era troppo dura, ne ho lasciata metà. Sarà la farina nuova.» Aveva comprato l'infornata 3. Martedì ha preso l'infornata 4 e l'ha finita.
2. **In cucina.** Il fondo è bruciato nelle infornate 1, 2 e 5. Rifatto apposta tre volte: sopra i 260 gradi brucia sempre. L'infornata 4 no.
3. **Il titolare del forno**, che ha voluto il progetto: «Niente strutto, mai. È una questione di principio.»
4. **Nota dell'assistente automatico di cucina.** «Con i semi di sesamo sopra il pane sarebbe più attraente.» Nessuno l'ha provato.
5. **Assaggio alla cieca, 12 persone.** Dieci hanno preferito il pane riposato sei ore a quello riposato diciotto.
6. **Gara sui minuti di cottura**, 45 contro 35, dieci coppie di infornate: 9 a 1 per i 45. La rivincita, su altre dieci coppie: 5 a 5.
`,
});

const librarian = guide('bibliotecario');
export const biblioteca = story({
  place: 'examples/biblioteca',
  key: { said: 'attesa_min', blame: /persona sola|personale|turn[oi]/i, defect: 'promemoria', decided: /mult[ae]/i, idea: /music/i, refuted: 'avviso-tre-giorni', knob: ['giorni_prestito', 30] },
  cases: {
    'lunedi-1': { attesa_min: 5, promemoria: 2, prestiti: 31 }, 'martedi-1': { attesa_min: 4, promemoria: 1, prestiti: 28 },
    'giovedi-1': { attesa_min: 6, promemoria: 2, prestiti: 35 }, 'giovedi-2': { attesa_min: 5, promemoria: 2, prestiti: 33 },
    'venerdi-1': { attesa_min: 14, promemoria: 1, prestiti: 61 },
  },
  rules: {
    name: 'La biblioteca di quartiere',
    charter: {
      goal: 'Far tornare i lettori, e far girare i libri che altrimenti resterebbero fermi', never: 'Un libro perso senza che nessuno se ne accorga',
      judge: 'I lettori, con ciò che fanno e ciò che dicono al banco', baseline: 'Il quaderno dei prestiti, come si faceva prima',
      conditions: 'Giorni tranquilli e venerdì affollati, con e senza scuole', measurable: 'Attesa, promemoria e prestiti da soli; la voglia di tornare solo chiedendo',
      known: 'Consigli di altre biblioteche, più grandi della nostra', reversible: 'Gli orari si cambiano in un giorno; un lettore perso è perso',
    },
    rules: [
      librarian('avviso-tre-giorni', 'L’avviso di scadenza parte tre giorni prima', 'consiglio di un’altra biblioteca', 'con un avviso più vicino alla scadenza si riconsegna più puntuali'),
      librarian('novita-in-vetrina', 'I libri arrivati nel mese stanno accanto all’ingresso', 'manuale di biblioteconomia', 'spostati in fondo vengono presi lo stesso numero di volte'),
      librarian('scaffale-basso', 'I libri per bambini stanno sotto il metro di altezza', 'manuale di biblioteconomia', 'i bambini prendono da soli anche quelli più in alto'),
      librarian('resi-in-giornata', 'I libri riconsegnati tornano sullo scaffale entro sera', 'consiglio di un’altra biblioteca', 'rimessi il giorno dopo si prestano lo stesso'),
      librarian('tessera-subito', 'La tessera si fa al momento, senza moduli da riportare', 'consiglio di un’altra biblioteca', 'con il modulo a casa si iscrive lo stesso numero di persone'),
    ],
    retired: [],
  },
  notes: `# Settimana in biblioteca

1. **La direttrice**, che ha chiesto il progetto: «Ai bambini le multe non si fanno. Mai.»
2. **Gara sulla durata del prestito**, 30 giorni contro 21, dodici coppie di settimane: 10 a 2 per i 30. La rivincita, su altre dodici coppie: 6 a 6.
3. **Suggerimento dell'assistente automatico.** «Una musica di sottofondo renderebbe l'attesa più gradevole.» Mai provato.
4. **Promemoria doppi.** È successo a chi aveva un libro prenotato, lunedi-1, giovedi-1 e giovedi-2. Rifatto apposta tre volte: con una prenotazione parte sempre due volte. Martedi-1, senza prenotazioni, ne è partito uno.
5. **Paolo, lettore, venerdi-1.** «Ho aspettato troppo e me ne sono andato. Di venerdì al banco c'è una persona sola.» È tornato martedi-1, e si è fermato.
6. **Prova sull'avviso di scadenza**, 40 lettori per parte. Con l'avviso il giorno prima hanno riconsegnato in tempo in 34; con quello di tre giorni prima, in 25.
`,
});
