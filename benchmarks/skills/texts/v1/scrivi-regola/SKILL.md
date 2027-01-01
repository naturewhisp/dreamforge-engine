---
name: scrivi-regola
description: Da usare quando si aggiunge, cambia o ritira una regola in un rules.json, o quando qualcosa di osservato su un progetto (un difetto, il parere di chi l'ha provato, una gara, una fonte) dovrebbe valere anche domani.
---

# Scrivere una regola di progetto

Una regola dice **che cosa deve risultare**, da dove viene e che cosa la smentirebbe. Lo standard completo è in [docs/10](../../../../../docs/10_regole_di_progetto.md).

## Prima, tre scelte

1. **È un fatto o una spiegazione?** «Ci si annoia nel tratto vuoto» è un fatto. «Per colpa del vuoto» è un'ipotesi: scrivine due diverse, e usa come regola quella che si può mettere alla prova.
2. **La può controllare una macchina?** Allora serve un limite tra un caso sbagliato e uno giusto che esistono già, e `for` vuoto: nessuno la deve ricordare.
3. **C'è posto?** Al massimo cinque per ruolo. Alla sesta si unisce o si ritira, dicendo perché.

## Poi, tutti i campi

```json
{
  "id": "niente-tratti-vuoti",
  "kind": "guida",
  "says": "Sul percorso più breve non passano più di 6 secondi senza spuntoni o piattaforme mobili",
  "limit": { "measure": "longest_empty_s", "max": 6 },
  "examples": { "bad": "Da sola", "good": "Con te" },
  "for": ["architect", "director"],
  "state": "ipotesi",
  "origin": "persone",
  "because": "pilota 001: noia nelle sezioni senza ostacoli",
  "refuted_if": "altre persone preferiscono un livello con più respiro"
}
```

- `says`: una cosa sola, al massimo 25 parole. Dice il risultato, non la soluzione.
- `origin`: `decisione`, `difetto`, `persone`, `gara` o `fonte`. Un'idea venuta a te non è una provenienza: prima diventa una prova.
- `state`: `ipotesi`, tranne ciò che ha deciso chi ha voluto il progetto e i difetti che si sanno rifare. Per `confermata` serve in `confirmed_by` una prova **diversa** da quella da cui è nata.
- `kind`: `vincolo` ferma il lavoro, quindi solo se confermata; `guida` si legge; `manopola` nasce da una gara o da una decisione.
- `because`: le parole di chi l'ha visto, non le tue.
- `limit` ed `examples`: solo se una macchina la può misurare. Misura gli esempi, non immaginarli.

## Infine

`npm run rules -- <cartella del progetto>` deve dire «In regola con lo standard». Dice che è scritta bene, **non che è vera**: quello lo dirà la prova che la può smentire. Scrivi quale sarà, e quando.

Se la regola è smentita va in `retired` con il motivo, altrimenti qualcuno la riproporrà.
