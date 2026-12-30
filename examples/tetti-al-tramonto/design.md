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
| 2026-12-30 | Musica generata da Cymatica, seme 100 | chi ha giocato, dopo il video: «non ci sta male» | in prova nella pagina |
| 2026-12-30 | Cercare altre coppie di elementi da combinare, come moneta e ostacolo | motivo dato da chi ha giocato, [lezione 001](lessons/001_combinare_non_aggiungere.md) | da fare |

## Domande aperte

- Il primo salto di spigolo, dal tetto 3, va accorciato perché insegni? Oggi perdona 8 gradi di mira contro i 20 di un salto diritto ([lezione 003](lessons/003_spigolo_contro_spigolo.md)).
- Che cosa rende questo gioco diverso dagli altri? "Prima che faccia buio" oggi è solo una frase: la luce non cambia mai. Potrebbe essere l'idea originale da sviluppare.
