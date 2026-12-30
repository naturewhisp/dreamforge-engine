# Tetti al tramonto: documento di design

Documento vivo (ADR-026, proposta). Dice che cosa vogliamo e **perché è cambiato**. I numeri che contano per il motore stanno in `concept.json`.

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
| 2026-12-30 | Accorciare i due salti che superano il 45% di fallimenti | risposta di chi ha giocato, misura del motore | in prova |
| 2026-12-30 | Più ostacoli al posto dei tratti vuoti | risposta di chi ha giocato, [ricerca 001](../../../docs/ricerche/001_salti_e_ostacoli.md) | in prova |

## Domande aperte

- La noia dipende davvero dalla mancanza di ostacoli? Risponde la prova alla cieca.
- Che cosa rende questo gioco diverso dagli altri? "Prima che faccia buio" oggi è solo una frase: la luce non cambia mai. Potrebbe essere l'idea originale da sviluppare.
