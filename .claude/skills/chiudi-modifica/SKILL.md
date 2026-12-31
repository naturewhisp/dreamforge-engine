---
name: chiudi-modifica
description: Da usare quando si sta per dire che una modifica a questo repository è finita, prima di fare un commit, di inviare un branch o di proporre l'unione a main.
---

# Chiudere una modifica

Una modifica è finita quando le prove sono passate **su questa versione**, non quando dovrebbero passare.

## 1. Esegui ciò che serve

| Hai toccato | Esegui |
|---|---|
| qualsiasi cosa | `npm test` e `npm run typecheck` |
| geometria o verificatore | `npm run conformance:random -- 11 200` e `npm run conformance:separate -- 11 40` |
| simulazione o giocatori simulati | `npm run conformance:dead-ends -- 11 30` |
| ciò che si vede o si sente nel gioco | `npm run film -- <livello> --out runs/film`, poi guarda i fotogrammi |
| kernel o delta | `npm run studio -- --replay --out <cartella di un lavoro già fatto>`: lo stato finale è identico |
| rendering, inferenza o snapshot | `npm run vram` sulla workstation; altrove scrivi che manca |
| un `rules.json` | `npm run rules -- <cartella del progetto>` |
| una skill | `npm run skills` |

Poi rifai `npm test` in una copia pulita, con i soli file che Git conosce: `git status` prima, e niente che si appoggi a `runs/`.

## 2. Rispondi a quattro domande

1. **La prova nuova è fallita per il motivo giusto?** Togli la correzione e guarda il messaggio, non solo il rosso.
2. **I numeri nei documenti vengono da questa versione?** Se il codice è cambiato dopo la misura, si rimisura.
3. **Quali documenti ora dicono il falso?** Contratti, decisioni e roadmap si correggono nello stesso commit.
4. **Che cosa non hai provato?** Sta scritto dove lo leggerà chi si fida del risultato.

## 3. Consegna così

```text
Cambia: che cosa può fare ora chi lo usa
Provato: comando, esito, per ognuno
Non provato: che cosa, e perché
Da decidere: una domanda sola, a chi spetta
```

L'unione a `main` è una decisione della persona: si chiede ogni volta, dopo che i controlli su GitHub sono passati.
