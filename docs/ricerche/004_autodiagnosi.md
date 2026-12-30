# Ricerca 004: un metodo che si controlla mentre si usa

- **Data:** 2026-12-30. **Autore:** Claude.
- **Domanda del responsabile:** si può ideare una sorta di autodiagnosi del metodo, per ottimizzarlo mentre si usa?
- **Risposta breve:** sì, ed è già in funzione: `npm run method`. A una condizione: **può regolare le manopole, non può correggersi l'esame da sola**.
- **Stato:** la decisione è nell'[ADR-033](../03_adr_decisioni_architetturali.md), accettata lo stesso giorno. Previsioni sigillate prima: [`predictions_autodiagnosi.md`](../../benchmarks/method/predictions_autodiagnosi.md), commit `c6d4753`. Collaudo: `tools/spikes/method/self_check.ts`.

## L'idea

Ogni strumento che giudica (il giocatore simulato, il voto automatico, le previsioni del modello, le nostre spiegazioni) **scommette contro la risposta più banale**. Comincia con 1. Se azzecca il capitale cresce, se sbaglia cala. A 20 è convalidato; quando è la risposta banale ad arrivare a 20, è smentito.

Il vantaggio è che si può guardare dopo ogni partita. Con le statistiche solite, chi guarda spesso prima o poi trova un risultato per caso.

## Che cosa dice oggi

| Strumento | Stato | A quanto sta |
|---|---|---|
| Il giocatore simulato sa **dove** si cade | **smentito** | oltre 1000 a 1 contro; 74 a 1 anche senza contare il tetto 3 |
| Il voto automatico ordina i livelli come chi gioca | in prova | 1,5 a 1 a favore |
| Il modello prevede quale livello piacerà | in prova | 3,9 a 1 a favore |
| Prevediamo **che cosa** succederà | in prova | 1,6 a 1 a favore |
| Indoviniamo il **perché** | in prova | 16 a 1 contro: quasi smentito |
| Una partita rigiocata dà lo stesso risultato | convalidato | nessuna eccezione |

Vale per una persona sola: con altre persone può cambiare.

E la prima gara tra regole si è chiusa mentre si lavorava ad altro: `Q3` più tollerante vince dopo 7 partenze, 6 volte su 7, +3,8 punti in media.

## Collaudo: guastare gli strumenti di proposito

| | Domanda | Risultato | Previsione |
|---|---|---|---|
| D1 | Uno strumento inutile viene creduto, guardando dopo ognuna di 60 partite? | statistica solita 25%, scommesse 2% | giusta |
| D2 | Quante partite per decidere? | 3 se è bravo, 2 se indica i posti sbagliati | troppo prudente: ne prevedevo 5-15 |
| D3 | Uno strumento buono che peggiora si vede? | dopo 2 partite; contando tutta la storia, 18. Falsi allarmi: 4% in 40 partite | giusta |
| D4 | Conviene far gareggiare le regole mentre si lavora? | sì; ma cambiare in fretta **non** fa danni come credevo | **sbagliata a metà** |
| D5 | Che cosa dirà sui dati veri? | giocatore simulato smentito, gli altri in prova | giusta; ma al voto automatico servono circa 14 prove, non 2-3 |

**Il collaudo ha trovato un difetto nell'autodiagnosi stessa.** Nella prima versione uno strumento smentito poteva riabilitarsi continuando a scommettere: aspettando abbastanza, un colpo di fortuna arrivava nel 46% dei casi. Adesso resta smentito finché non lo si corregge, e la versione nuova deve convincere di più.

**Quanto essere prudenti con una manopola?** Trecento partenze, sfidanti in media un po' peggiori della regola attuale:

| Quando si cambia | Voto guadagnato in media | Cambi in peggio | Alla fine peggio di prima |
|---|---:|---:|---:|
| Dopo 5 partenze favorevoli | +2,1 | 45% | 6% |
| Scommesse a 20, pazienza 60 | +0,9 | 2% | 1% |
| **Scommesse a 5, pazienza 15** | **+1,9** | **19%** | **1%** |

Per questo le asticelle sono due: severa per chi giudica, più bassa per ciò che si può rimettere com'era.

## Che cosa insegnano le fonti

- **Il voto finale non rivela che il metro è rotto** [F54]. Serve controllare il metro, non solo il risultato.
- **Pochi casi con risposta nota bastano**, purché il sistema non possa toccarli [F54]. Noi ne abbiamo già: vicoli ciechi costruiti apposta, difetti inseriti, partite registrate.
- **I problemi li trova chi sta fuori** [F55]. L'autodiagnosi non sostituisce chi gioca: gli dice quando serve.

## Limiti

- Le partite finte del collaudo cadono dove dice il loro mondo, e sono indipendenti tra loro. Quelle vere della stessa persona no.
- Le cadute precedenti alla partita 004 sono annotate a mano dal riepilogo.
- *Aggiornamento del 30 dicembre, sera:* la scala dei confronti ora si adatta ai dati, così vale per qualunque unità. Costa poco: +1,8 punti invece di +1,9 nella tabella qui sopra (ADR-035).
- La soglia di 20 è una convenzione: vuol dire credere a torto meno di una volta su venti, per ogni strumento.
