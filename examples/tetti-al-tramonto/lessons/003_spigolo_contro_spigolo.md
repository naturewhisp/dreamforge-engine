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

Manca il confronto decisivo: la versione «Da sola», che ha ancora il salto lungo, giocata oggi.

La misura in gradi vale comunque; ciò che è incerto è **perché si cadeva**. La mira di ogni salto, ora registrata, dovrebbe distinguere i due casi. La prova più pulita è lo stesso salto messo una volta all'inizio e una volta alla fine.

**Quando non vale, e che cosa non torna.** Gli ultimi salti di spigolo sono ancora più stretti, ± 4°, eppure lì non è caduto quasi mai. Forse a quel punto era più concentrato, o aveva imparato, o la vista era già girata nella direzione giusta, mentre dal tetto 3 si svolta subito dopo gli spuntoni. Da provare: la pagina ora registra la mira di ogni salto.
