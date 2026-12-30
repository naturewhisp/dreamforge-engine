# Lezione 003: spigolo contro spigolo conta la mira, non la distanza

- **Concetti:** difficoltà, giocatore-simulato
- **Vale per:** salti in 3D tra piattaforme squadrate, con salto di lunghezza fissa
- **Scaffale:** gioco, candidata allo studio
- **Forza:** misura del motore, più una persona
- **Smentita se:** altre persone cadono allo stesso modo su un salto diritto della stessa larghezza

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

**Quando non vale, e che cosa non torna.** Gli ultimi salti di spigolo sono ancora più stretti, ± 4°, eppure lì non è caduto quasi mai. Forse a quel punto aveva imparato, o la vista era già girata nella direzione giusta, mentre dal tetto 3 si svolta subito dopo gli spuntoni. Da provare: la pagina ora registra la mira di ogni salto.
