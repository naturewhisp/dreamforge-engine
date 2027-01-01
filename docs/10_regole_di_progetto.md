# Come nascono le regole di un progetto

**Versione:** 1.2, 2026-12-31 (ADR-036, ADR-038, ADR-039)
**Per chi:** chiunque scriva regole per un progetto, persona o agente. Vale per un gioco, un motore di ricerca, un forno.

Non esiste una ricetta che produca le regole giuste per qualsiasi cosa. Esiste però un modo di farle nascere che evita gli errori più comuni: scriverne troppe, scambiare un'impressione per una legge, non sapere più perché una regola c'è. Questo documento è quello standard. `npm run rules -- <progetto>` controlla la parte che una macchina può controllare.

## 1. Prima delle regole: otto domande

Si risponde in `charter`, dentro `rules.json`, prima di scrivere la prima regola. `npm run rules -- --new <cartella> <nome>` prepara il file.

| Domanda | Che cosa ne nasce |
|---|---|
| Che cosa deve riuscire a fare, e per chi? | l'obiettivo, e chi può dire la sua |
| Che cosa non deve succedere mai? | i primi vincoli |
| Chi o che cosa dice se è venuto bene? | gli strumenti di `method.json` |
| Qual è la risposta banale, quella da battere? | l'avversario di ogni strumento |
| In quali condizioni si userà, e che cosa si percepisce in ciascuna? | dove va provato: ciò che è chiaro in una condizione può sparire in un'altra |
| Che cosa si misura da soli, e che cosa si sa soltanto chiedendo? | quali regole può controllare una macchina |
| Che cosa sappiamo già da progetti simili, e quanto ci somigliano? | ipotesi di partenza, **solo ipotesi** |
| Quali scelte si possono rimettere com'erano, e quali no? | che cosa si prova in fretta, e che cosa con prudenza |

Se a una domanda non si sa rispondere si scrive proprio questo: è la prima cosa da scoprire.

## 2. Da dove può nascere una regola, e quanto pesa

| Provenienza (`origin`) | Appena nata è | Per pesare di più |
|---|---|---|
| **decisione** di chi ha voluto il progetto | già confermata; può essere un vincolo | — |
| **difetto** che si sa rifare | ipotesi; confermata se ha due esempi | un caso che la viola e uno che la rispetta |
| **persone** che usano o provano il risultato | ipotesi, guida | una seconda prova, meglio se alla cieca |
| **gara** vinta (`npm run race`) | manopola adottata, ma ipotesi | una rivincita vinta, su partenze nuove (ADR-038) |
| **fonte** esterna o altro progetto | ipotesi, guida | una prova fatta qui |

Un'idea venuta a un agente non è una provenienza. Prima diventa una prova, poi forse una regola.

## 3. Da un'osservazione a una regola, in cinque passi

1. **Scrivi che cosa è successo**, con le parole di chi l'ha visto. «Mi sono annoiato nelle sezioni senza ostacoli.»
2. **Separa il fatto dalla spiegazione.** Il fatto è dove ci si annoia; che la colpa sia dei vuoti è un'ipotesi. I nostri «perché» finora sono stati quasi sempre sbagliati ([ricerca 003](ricerche/003_il_metodo_alla_prova.md)): scrivine due diversi, non uno.
3. **Cerca una misura.** Se c'è, dai un limite che cada bene in mezzo tra un caso sbagliato e uno giusto: 6 secondi, se quello noioso ne ha 8 e quello piaciuto 3. Se non c'è, di' che cosa si vedrebbe. Meglio un confronto con la risposta banale che un numero fisso: il numero cambia con il computer e con il tempo, il confronto regge.
4. **Scrivi che cosa la smentirebbe**, prima di usarla.
5. **Decidi chi la deve sapere.** Se può controllarla la macchina, forse nessuno: `"for": []`. Attenzione: se `for` **manca**, la regola vale per tutti e occupa un posto in ogni ruolo.

### Quando chi usa il risultato sbaglia

Prima di chiamarlo «difficile», o «distrazione», ci si fanno quattro domande, in quest'ordine (ADR-039):

1. **Lo strumento ha letto bene?** Un numero strano si riguarda alla fonte, prima di spiegarlo.
2. **Se ne poteva accorgere?** Che cosa vedeva, sentiva o leggeva nel momento della scelta, in ogni condizione in cui il risultato si usa.
3. **Che cosa ha fatto di diverso da quando gli riesce?** Si confrontano gli errori con i successi **nello stesso punto**, non con la media.
4. **È difficile perché lo vogliamo?** Solo adesso. Se sì, resta; se no, si corregge la causa, non il sintomo.

Poi si guarda l'insieme: **tutto ciò che si percepisce invita alla stessa cosa?** Se l'occhio, l'orecchio e la mano ricevono inviti diversi, chi usa il risultato paga la differenza.

### Quando una persona propone un'idea

L'idea si conserva con le sue parole. Diventa un'ipotesi quando ha una misura, un avversario banale e una smentita; poi si cerca la prova più piccola che la metta in difficoltà. **Chi l'ha proposta deve poter sapere com'è finita**, anche se è finita male.

## 4. Com'è scritta una regola

- **Una cosa sola.** Se ne viene smentita metà, non si sa quale tenere.
- **Al massimo 25 parole.**
- **Niente parole che ognuno intende a modo suo**, come «adeguato» o «giusto», a meno che ci sia un limite misurabile.
- **Dice il risultato, non la soluzione**, così chi lavora può trovarne una migliore.
- **Ha una provenienza e una smentita.** Senza, è un dogma.
- **Aggiunge qualcosa.** Ciò che chi lavora farebbe comunque, o che è già scritto altrove, non va ripetuto.

## 5. Quante

**Al massimo cinque per ruolo**, le più importanti per prime. Non è una questione di ordine: anche i modelli migliori cominciano a non rispettarle tutte oltre le cinque o sei insieme [F57], quelli piccoli peggiorano prima [F56], e i file di istruzioni scritti da un modello, in media, non hanno aiutato [F58].

Quando si arriva a sei si sceglie: unire, ritirare, o lasciar controllare alla macchina. Le manopole non contano, perché nessuno le deve ricordare.

## 6. La vita di una regola

```text
osservazione → ipotesi → confermata → (vincolo, se serve bloccare)
                  ↓            ↓
              ritirata ←───────┘
```

- **Ipotesi:** la leggono i ruoli, con scritto che è un'ipotesi. Non può fermare nessuno.
- **Confermata:** una prova diversa da quella da cui è nata.
- **Ritirata:** smentita, oppure inutile. Resta in `retired` con il motivo, altrimenti qualcuno la riproporrà.
- **Comune a un genere:** solo dopo aver aiutato **due progetti**, elencati in `helped`. In un progetto nuovo si può spegnere, dicendo perché.

**Ogni tanto si prova a toglierne una.** Se il risultato non peggiora, non serviva. Con agenti veri è una gara come le altre: con la regola e senza.

## 7. Che cosa controlla la macchina, e che cosa no

`npm run rules` controlla: le otto risposte, la provenienza e il peso, la lunghezza, le parole vaghe, gli esempi (li misura davvero), il numero per ruolo, le contraddizioni, i doppioni, le regole ritirate che ritornano.

Non può dire se una regola è **vera**, se manca quella importante, o se una risposta alle otto domande è onesta. Quello resta a chi conosce il progetto, e alle prove.

## 8. Due progetti in regola

- [`examples/tetti-al-tramonto/rules.json`](../examples/tetti-al-tramonto/rules.json): un gioco, sei regole.
- [`knowledge/rules.json`](../knowledge/rules.json): la ricerca nella documentazione, tre regole.
