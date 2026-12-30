# Lezione 003: spigolo contro spigolo conta la mira, non la distanza

- **Concetti:** difficoltà, giocatore-simulato
- **Vale per:** salti in 3D tra piattaforme squadrate, con salto di lunghezza fissa
- **Scaffale:** gioco, candidata allo studio
- **Forza:** misura del motore, più una persona
- **Smentita se:** altre persone cadono allo stesso modo su un salto diritto della stessa larghezza, o lo stesso salto di spigolo non dà problemi quando sta più avanti nel livello

**In una frase.** A parità di vuoto, un salto da spigolo a spigolo perdona meno della metà dell'errore di mira di un salto diritto.

**Perché ci crediamo.** L'ha indicato chi giocava: dal tetto 3 cadeva nel vuoto, su un salto «da angolo ad angolo, con meno superficie di atterraggio». Il motore conferma (`tools/spikes/corner_jump.ts`, leva tenuta ferma, partenza dal centro):

| Vuoto | Di fronte | Spigolo contro spigolo |
|---|---:|---:|
| 2,5 m | ± 20° | ± 14° |
| 3 m | ± 20° | ± 10° |
| **3,57 m, il tetto 3** | ± 20° | **± 8°** |
| 4,07 m | ± 20° | ± 4° |

Di fronte la larghezza del vuoto non cambia niente, finché ci si arriva. Di spigolo ogni mezzo metro si paga.

**Perché il simulatore non lo vedeva.** Sbaglia la mira al massimo di 7°: sempre dentro gli 8° del tetto 3. Un pollice su uno schermo sbaglia di più.

**Come usarla.** Il primo salto di spigolo di un gioco va corto, così insegna. Per renderlo più facile senza accorciarlo si può girare la piattaforma, o allargarla. La difficoltà va misurata in gradi di mira, non solo in metri.

**La spiegazione rivale.** L'ha proposta lo stesso giocatore: forse cadeva lì perché **all'inizio si è più distratti**, non perché quel punto sia difficile. I dati raccolti finora non separano le due cause, perché il tetto 3 sta sempre all'inizio.

| Se la causa è la distrazione | Se la causa è lo spigolo |
|---|---|
| la mira è peggiore in tutti i primi salti, anche quelli facili | la mira è uguale, ma lì l'errore non viene perdonato |
| migliora lungo il livello e da una partita all'altra | si continua a cadere lì anche nelle partite successive |
| spiega perché gli ultimi spigoli, più stretti, non danno problemi | non lo spiega |
| fatica a spiegare cinque cadute di fila nello stesso punto | le spiega |

**La prima partita con la mira registrata non decide.** Sulla versione «Con te», nel pomeriggio:

- nessuna caduta dal tetto 3, ma la mira lì era di 3 gradi: sarebbe riuscito **anche il salto lungo di prima**. Il merito non si può dare alla modifica;
- la mira non è peggiore all'inizio: errore tipico di 3 gradi in tutte e tre le parti del livello. Non c'è traccia di distrazione, ma chi giocava sapeva che si parlava di quel punto;
- quasi nessuna caduta dipende dalla mira: tre sono sugli spuntoni, due dalla piattaforma mobile.

**La seconda, «Da sola», col salto lungo di prima** (partita 004): riuscito al primo tentativo, con 4 gradi di errore. Le due cadute dal tetto 3 erano sugli spuntoni, prima del salto. La mira non è peggiore all'inizio. Però stavolta giocava dal computer, e forse con il telefono sarebbe andata diversamente: la causa resta aperta.

La misura in gradi vale comunque; ciò che è incerto è **perché si cadeva**. La mira di ogni salto, ora registrata, distingue i due casi: in una simulazione dei due mondi bastano da 2 a 7 partite, **dallo stesso dispositivo**. Con le sole cadute ne servirebbero da 10 a più di 120. Spostare il salto alla fine, che qui era indicato come la prova più pulita, non fa risparmiare niente ([ricerca 003](../../../docs/ricerche/003_il_metodo_alla_prova.md)).

**Quando non vale, e che cosa non torna.** Gli ultimi salti di spigolo sono ancora più stretti, ± 4°, eppure lì non è caduto quasi mai. Forse a quel punto era più concentrato, o aveva imparato, o la vista era già girata nella direzione giusta, mentre dal tetto 3 si svolta subito dopo gli spuntoni. Da provare: la pagina ora registra la mira di ogni salto.
