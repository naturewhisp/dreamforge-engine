---
name: da-osservazione-a-regola
description: Da usare quando si aggiunge, cambia o ritira una regola in un rules.json, o quando qualcosa di osservato su un progetto (un difetto, il parere di chi l'ha provato, una gara, una fonte) dovrebbe valere anche domani.
---

# Scrivere una regola di progetto

**Un'osservazione debole non si butta: pesa meno.** Per ognuna trova la sua riga, e scrivi ciò che dice.

| Che cosa è successo | Che cosa scrivi |
|---|---|
| Lo dice chi usa o prova il risultato, **anche una persona sola** | una `guida`, `origin: persone`, `state: ipotesi`. Il fatto, non la spiegazione che ne dà |
| L'ha deciso chi ha voluto il progetto | una regola, `origin: decisione`, `state: confermata`, **anche se non si può misurare** |
| Un difetto che si sa rifare | una regola con `limit` e due `examples`, `origin: difetto`. Così può essere `confermata`, e anche `vincolo` |
| Una gara vinta | una `manopola` con il valore che ha vinto, `origin: gara`, `state: ipotesi`. Se la rivincita non è vinta **resta ipotesi, non sparisce** |
| Succede ciò che una regola aveva scritto in `refuted_if` | quella regola passa in `retired`, con il motivo |
| Un'idea di un agente che nessuno ha provato | nessuna regola: nelle note proponi la prova |

**Cinque posti per ruolo.** Li occupano solo le regole con quel ruolo in `for`. Se una regola ha un `limit` la controlla la macchina: metti `"for": []` e non occupa posto. Se i posti non bastano ancora, ritira la meno provata e dillo nelle note.

## I campi

```json
{
  "id": "niente-tratti-vuoti",
  "kind": "guida",
  "says": "Sul percorso più breve non passano più di 6 secondi senza spuntoni o piattaforme mobili",
  "limit": { "measure": "longest_empty_s", "max": 6 },
  "examples": { "bad": "Da sola", "good": "Con te" },
  "for": [],
  "state": "ipotesi",
  "origin": "persone",
  "because": "pilota 001: noia nelle sezioni senza ostacoli",
  "refuted_if": "altre persone preferiscono un livello con più respiro"
}
```

- `says`: una cosa sola, al massimo 25 parole, niente «adeguato» o «giusto».
- `limit`: cade in mezzo tra il caso sbagliato e quello giusto. Misura tutti e due gli esempi.
- `refuted_if`: che cosa si vedrebbe se fosse falsa, in almeno quattro parole.
- `confirmed_by`: solo per una seconda prova, diversa dalla prima, **e vinta**.
- `knob`: solo per una `manopola`, `{ "name": …, "value": … }`. Il nome è tra i `knobs` di `method.json`.

## Prima di consegnare

Conta. Ogni osservazione finisce nelle note con una riga: «regola *id*», «ritirata *id*» o «prova da fare». Se una finisce in «nessuna regola» e non è un'idea mai provata, torna alla tabella.
