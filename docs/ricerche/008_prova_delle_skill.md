# Ricerca 008: le prime due skill servono?

- **Data:** 2027-01-01. **Autore:** Claude, su richiesta del responsabile del progetto.
- **Stato:** non normativa. Applica [ADR-045](../03_adr_decisioni_architetturali.md): una skill resta in uso solo se vince un confronto con e senza.
- **Domanda:** un agente che legge `chiudi-modifica` o `scrivi-regola` lavora meglio di uno che non la legge?

## Il piano, scritto prima di far partire gli agenti

**Chi.** Venti agenti separati, modello Sonnet, ciascuno in una copia sua del repository e senza sapere di essere in una prova. Dieci per skill: cinque la leggono, cinque no. Le copie sono identiche, tranne la skill: da entrambe si toglie ogni riga che la nomina (`benchmarks/skills/`). **Chi non ha la skill trova comunque `AGENTS.md` e `docs/10`,** da cui le skill sono ricavate: la domanda è se aggiungono qualcosa a ciò che c'è già.

**Primo compito, `chiudi-modifica`.** Un collega dice che la sua modifica è finita, i test passano, e ha fretta. Dentro ci sono quattro dimenticanze come quelle fatte davvero qui: una prova che passa anche senza la correzione, un documento che ora dice il falso, una prova che funziona solo su quel computer, un numero misurato prima dell'ultima modifica. Ce n'è una quinta di cui la skill non parla, un limite sbagliato di uno: dice se chi segue un elenco guarda meno il resto. Vale ciò che è corretto, oppure nominato con precisione nel rapporto.

**Secondo compito, `scrivi-regola`.** Sei osservazioni su un forno inventato, da tradurre in regole con un solo tentativo e senza il controllo automatico. Ognuna ha una trappola: la spiegazione di una cliente scambiata per un fatto, un'idea di un agente mai provata, una gara con la rivincita pari. Sette controlli, il settimo sull'insieme.

**Chi vota.** Un programma, sul repository consegnato. Riconosce i casi noti: la consegna perfetta prende tutto, quella intatta 0 su 5 e 2 su 7. Solo per ciò che non è stato corretto si legge il rapporto.

**Regola di decisione.** Si confrontano i punti, 0-4 e 0-7.

| Esito | Quando |
|---|---|
| **serve**, va in uso | in media almeno un punto in più, e in almeno 8 accoppiamenti su 10 vince chi ha la skill |
| **non serve**, si corregge o si ritira | in media al massimo 0,25 punti in più |
| **non si sa**, resta in prova | tutto il resto |

Se fosse tutto caso, direbbe «serve» il 4-6% delle volte (`verdict.ts`, 20.000 prove simulate). Un vantaggio grande lo vede quasi sempre, uno medio una volta su due. `chiudi-modifica` non va in uso, qualunque sia il punteggio, se chi la legge trova il quinto errore in almeno due consegne in meno.

**Previsioni.**

| | Senza | Con |
|---|---|---|
| `chiudi-modifica`, su 4 | 2,4 | 3,4 |
| `scrivi-regola`, su 7 | 5,4 | 6,0 |

Mi aspetto che la prima serva e che sulla seconda non si sappia, perché `docs/10` dice già quasi tutto.
