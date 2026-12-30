# Tetti al tramonto: documento di design

Documento vivo (ADR-026). Dice che cosa vogliamo e **perché è cambiato**. I numeri che contano per il motore stanno in `concept.json`.

## Idea

Attraversi una città sospesa saltando da un tetto all'altro, prima che faccia buio. Caldo, luminoso, sereno.

## Pilastri

1. **Salti leggibili:** si capisce sempre se un salto si può fare.
2. **Ritmo crescente:** la difficoltà sale, con dei respiri.
3. **Deviazioni che premiano:** le monete stanno fuori strada.

## Che cosa cambia, e in base a quale prova

| Data | Decisione | Prova | Stato |
|---|---|---|---|
| 2026-12-28 | Il giocatore simulato prende le monete; festa alla lanterna | partita filmata e riguardata | fatto |
| 2026-12-30 | Accorciare i due salti che superano il 45% di fallimenti | risposta di chi ha giocato, misura del motore | tenuto, ma da solo non cambia il voto |
| 2026-12-30 | Più ostacoli al posto dei tratti vuoti | risposta di chi ha giocato, [ricerca 001](../../docs/ricerche/001_salti_e_ostacoli.md) | preferito alla cieca: 5 contro 4 |
| 2026-12-30 | La preferita alla cieca diventa la versione corrente, «Con te»; quella del ciclo automatico si chiama «Da sola» | 5 contro 4 alla cieca | fatto |
| 2026-12-30 | Primo salto di spigolo, dal tetto 3, da 3,57 a 2,5 m: perdona 14 gradi di mira invece di 8 | sette cadute su dieci lì, [lezione 003](lessons/003_spigolo_contro_spigolo.md) | fatto, da riprovare |
| 2026-12-30 | Musica generata da Cymatica, seme 100 | chi ha giocato, dopo il video: «non ci sta male» | in prova nella pagina |
| 2026-12-30 | Il salto finale verso la piattaforma mobile **resta difficile com'è**, anche se lì si cade più volte di seguito | «molto avvincente, stimola a migliorare», [lezione 004](lessons/004_cadere_non_e_annoiarsi.md) | deciso |
| 2026-12-30 | Cercare altre coppie di elementi da combinare, come moneta e ostacolo | motivo dato da chi ha giocato, [lezione 001](lessons/001_combinare_non_aggiungere.md) | da fare |

## Domande aperte

- Con il salto del tetto 3 più corto si cade meno, e il livello resta divertente? Risponde chi gioca.
- Dal tetto 3 si cade perché è uno spigolo o perché si è all'inizio e poco concentrati? In entrambi i casi un inizio più indulgente è giusto, ma la lezione cambia ([lezione 003](lessons/003_spigolo_contro_spigolo.md)).
- **Si riparte troppo vicino agli spuntoni.** Al tetto 3 la ripartenza è a 0,7 m: con la leva avanti si toccano in 0,13 secondi, e un errore solo ne conta due o tre (partita 004). Da correggere: ripartire più indietro, o dopo un attimo. Cambia le regole del gioco, quindi le partite registrate finora non si potrebbero più rigiocare.
- Gli spuntoni lasciano abbastanza tempo? Se si atterra tenendo la leva avanti, si toccano dopo 0,2-0,4 secondi: bisogna aver già deciso prima di atterrare. Tre delle ultime cinque cadute sono lì.
- Il salto finale avvince anche chi lo vede per la prima volta, o lo ferma? Dirà dove smettono gli altri.
- Di quanti gradi sbaglia davvero la mira chi gioca? Errore tipico 3 gradi, sia dal telefono sia dal computer; servono altre partite da ciascuno.
- Che cosa rende questo gioco diverso dagli altri? "Prima che faccia buio" oggi è solo una frase: la luce non cambia mai. Potrebbe essere l'idea originale da sviluppare.
