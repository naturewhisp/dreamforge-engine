# Ricerca 006: un giocatore che vede, e che sa giocare a giochi diversi

- **Data:** 2026-12-31. **Autore:** Claude, nel ruolo di Ricercatore, su richiesta del responsabile del progetto.
- **Stato:** non normativa. Ciò che ne segue è proposto nell'[ADR-044](../03_adr_decisioni_architetturali.md).
- **Domanda:** Cymatica prevede algoritmi perché il gioco giochi sé stesso, non ancora scritti. Possiamo fare qualcosa del genere qui, che serva a tutti e due?
- **Si rifà con:** `node tools/spikes/method/player_vs_people.ts 40`. Per farlo giocare: `npm run play -- examples/tetti-al-tramonto --profile gioco`.

## Risposta breve

**Sì, e funziona meglio di quanto mi aspettassi.** Lo schema è l'alternativa C della ricerca di Cymatica: vede in ritardo, immagina poco avanti, sceglie, sbaglia un po'. Il motore è uno solo e **non sa a che gioco gioca**; ogni gioco gli dice che cosa si vede, quali mosse esistono e quanto si è contenti di dove si arriva.

- Senza limiti finisce tutti i nostri livelli con tutte le monete, senza che nessuno gli abbia insegnato come. Prima servivano 540 righe scritte per i salti.
- Con i limiti tarati, tempo, cadute e margine sugli spuntoni somigliano a quelli della persona.
- Ha già trovato **due difetti nostri** che nessuno aveva visto.

## Contro le persone

Sette partite di una persona sola. I limiti sono stati scelti su «Con te», confrontando con la media delle sette; «Da sola» non è mai stato simulato durante la scelta, ma le sue partite erano nella media. **Non è quindi una prova indipendente:** quella arriva con le partite nuove.

| | Tempo | Cadute a partita | Oltre gli spuntoni | Fermo |
|---|---:|---:|---:|---:|
| «Da sola», persona (4) | 48 s | 1,00 | 1,00 m | 40% |
| «Da sola», simulato (40) | 53 s | 1,10 | 1,02 m | 38% |
| «Con te», persona (3) | 49 s | 1,33 | 0,82 m | 43% |
| «Con te», simulato (40) | 54 s | 1,27 | 1,02 m | 38% |

**Dove si cade,** contro «ugualmente dappertutto»: il giocatore nuovo è **1,6 a 1 a favore**, quello di prima 1.013 a 1 contro. Con otto cadute non è una conferma. Prevede poche cadute sul tetto 3, dove la persona ne ha fatte quattro su otto.

## Le quattro prove di Cymatica

| | Sul nostro gioco | Su un piccolo gioco di schivate |
|---|---|---|
| **P1**, senza limiti quasi non sbaglia | 0 cadute | 0,07 colpi a partita; chi scappa senza immaginare, 2,0 |
| **P2**, meno limiti, meno errori | 0 – 0,21 – 1,14 – 24,6 cadute | 0,0 – 1,3 – 11 colpi |
| **P3**, più facile, meno errori | senza spuntoni 0,75 invece di 1,27 | preavvisi più lunghi o meno minacce: meno colpi, a ogni abilità |
| **P4**, somiglia alle persone | vedi sopra: promettente, da confermare | non si può fare |

Il gioco di schivate è un modello minimo scritto per le prove (`engine-core/web/test/play/dodge.ts`). Dimostra che lo schema regge quel **genere**; non dice niente sui numeri di Cymatica.

## Che cosa conta davvero

- **Accorgersi richiede tempo.** La persona si ferma 0,77 secondi prima di ogni salto. Il giocatore ci arriva solo se per trovare la meta dopo ci mette 0,75 secondi.
- **Ci si tiene in mezzo.** Bordo e spuntoni fanno paura allo stesso modo.
- **In volo l'altezza inganna.** Sullo schermo «più in alto» e «più avanti» sono la stessa cosa: chi guarda il personaggio e non la sua ombra crede di essere più avanti, e frena presto. Con questo solo inganno, regolato da 0 a 0,3, il margine scende da 1,27 a 0,87 m, gli spuntoni presi salgono da 0 a 7%, e le cadute si spostano da sole sui tetti con gli spuntoni. È un'ipotesi (**V4**); l'effetto dipende dall'inclinazione, quindi `telecamera_001` la mette alla prova.
- **La prudenza ha un prezzo.** Nel gioco di schivate chi si tiene lontano da tutto si fa chiudere in un angolo. E chi esita troppo deve prima o poi buttarsi, altrimenti resta fermo per sempre.
- **L'immaginazione può essere approssimata.** Scatole e gravità: 5 centimetri di errore su un salto intero, e quasi due ordini di grandezza più veloce della simulazione vera. Una partita di 50 secondi costa circa 2 secondi di calcolo.

## Che cosa ha trovato

1. **Si poteva morire per sempre.** Toccando gli spuntoni nel passo esatto in cui si salva il punto di ripartenza, si ripartiva dentro gli spuntoni: 10.529 morti di fila, anche senza premere niente. Corretto, con una prova.
2. **Buttavamo livelli buoni.** Il giocatore di prima dichiara «non si può finire» anche quando si può. Nell'ultimo lavoro di «Tetti al tramonto» ha scartato così 4 livelli su 135 tentativi: quello nuovo **li finisce tutti e quattro**, con una partita registrata a dimostrarlo.
3. **La persona gira la vista di continuo.** Dai soli comandi si può ricostruire dove guardava: si ferma e si gira circa venti volte a partita. Dei 143 secondi in cui è rimasta ferma, 81 vengono subito prima di un giro. La telecamera automatica non basta. Ipotesi **V3**: se all'atterraggio si gira da sola verso la meta dopo, si gioca più in fretta e con meno fatica. *Smentita se* la persona continua a girarla altrettanto.

## Limiti

- Una persona sola, un gioco solo, un dispositivo solo. I ritardi vengono da Cymatica, tutto il resto è tarato qui.
- Conosce la strada: sa qual è la prossima meta, se ne accorge solo in ritardo. Non dice se un livello si **capisce**.
- Non si annoia e non si diverte. In 2-3 partite su 40 non arriva in fondo in tre minuti: una persona avrebbe trovato un altro modo, o smesso.
- Il principiante cade 25 volte a partita: è un profilo inventato, non misurato. Non si usa per decidere.

## Che cosa può prendere Cymatica

Il **metodo**, non il codice, che è in TypeScript: le tre cose da chiedere al gioco, i limiti e la loro forma (accorgersi, vedere in ritardo, mano, orizzonte, prudenza, pazienza), e l'ordine delle prove. Il passo 1 della sua ricerca, la prova breve, ha già qui un esempio che funziona. Due avvertenze nate dai nostri errori: ogni piano va immaginato almeno fino al ripensamento successivo, altrimenti stare fermi sembra gratis; e dopo un colpo ciò che si era visto prima non vale più.
