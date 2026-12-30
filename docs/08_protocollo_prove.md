# Protocollo delle prove con persone

**Versione:** 1.1, 2026-12-28 (previsione sigillata e due domande in più, ADR-024; soglie invariate)
**Stato:** soglie confermate dal responsabile il 2026-12-27. La prova è ancora **chiusa**: si apre in M2, quando c'è un livello progettato da un agente. Fino ad allora domande e soglie si possono ancora correggere, dopo no.

Metodo ripreso da Cymatica [F24]. Motivi nell'ADR-020 e nella specifica, §5.8.

---

## 1. A che cosa serve

Rispondere a tre domande che nessun voto automatico può chiudere:

1. il livello si gioca senza sentirsi presi in giro;
2. ciò che il giocatore simulato trova difficile lo è anche per le persone;
3. chi gioca si diverte.

La terza per ora si misura soltanto: senza un termine di paragone una soglia sarebbe inventata.

## 2. Livelli

| Livello | Seme | Uso |
|---|---|---|
| Riscaldamento | 1 | già visto da chi sviluppa: non conta |
| A, B, C | 901, 902, 903 | **riservati** |

I semi stanno in `benchmarks/human_trial.json`. Finché `open` vale `false`, i comandi `design` e `studio` li rifiutano. Un livello riservato che qualcuno ha guardato per mettere a punto il sistema non vale più: si sostituisce il seme.

## 3. Svolgimento

1. Il responsabile mette `open` a `true` con un commit.
2. Si generano i tre livelli con la configurazione da valutare e si annota il commit.
3. **Previsione sigillata.** Il Critic scrive nella cartella `playtests/` del gioco che cosa risponderanno le persone a ogni domanda e in quale secondo si annoieranno. Si fa un commit prima della prima partita, e il file non si tocca più. Chi gioca non lo legge.
4. Ogni persona gioca due minuti di riscaldamento, poi A, B e C in ordine diverso dalle altre. Può smettere quando vuole.
5. A fine partita la pagina **salva la partita nel proprio archivio**, se ne ha uno, e lo dice prima di cominciare (vedi «Che cosa si salva»). Altrimenti si copia il riepilogo, o si preme **Salva l'ultima partita** e si consegna il file.
6. Risponde alle domande del §4 dopo ogni livello, prima di vedere i voti automatici.
7. `npm run plays -- <livelli> <partite>` rigioca ogni partita, da un file singolo o dall'archivio scaricato. Una partita che non si ripete identica è esclusa, e si dice perché.

Servono almeno cinque persone. Chi ha sviluppato il livello può giocare, ma non conta.

**Il posto conta quanto il passaggio.** Chi comincia è più distratto e sta ancora prendendo la mano: una caduta all'inizio non dimostra che quel punto sia difficile. Prima di dare la colpa a un passaggio lo si prova anche in un altro punto del livello, oppure si guarda se la mira è peggiore in tutti i primi salti.

**Che cosa si salva.** Comandi, esito, nome della versione, ora, misura dello schermo e se è a tocco. Niente nome, contatti o identificativi. Tre conseguenze da tenere presenti:

- **non è anonimato perfetto:** se gioca una persona sola, l'ora basta a riconoscerla. Per questo legge solo chi gestisce la pagina;
- **scrive solo chi gestisce la pagina.** Se la si condivide con altri, a loro resta il riepilogo da copiare, e la pagina lo dice. Per raccogliere le partite di cinque persone serve un altro modo: è da decidere;
- **chi chiude la pagina a metà partita non lascia traccia.** È il caso che più interesserebbe, perché dice dove si smette.

## 4. Domande dopo ogni livello

«Non so» è ammesso, ma non conta come risposta favorevole.

| | Domanda | Risposte | Dimensione |
|---|---|---|---|
| 1 | Quando sei caduto, avevi capito perché? | sempre, quasi sempre, a volte, mai, nessuna caduta | chiarezza |
| 2 | Ti sei mai trovato bloccato, senza poter più andare avanti? | no; sì, dove | correttezza |
| 3 | I comandi hanno fatto quello che volevi? | sì, in parte, no | controllo |
| 4 | Sapevi sempre dove andare? | sì, quasi sempre, no | obiettivi |
| 5 | È diventato più difficile andando avanti? | sì, no | sfida |
| 6 | Quanto ti sei divertito? | da 1 a 5 | divertimento |
| 7 | C'è un punto in cui ti sei annoiato o innervosito? | no; sì, dove e quale dei due | ritmo |
| 8 | Ne giocheresti un altro così? | da 1 a 5 | curiosità |

Le dimensioni si ispirano al miniPXI [F31], ma le domande sono nostre: non hanno la convalida del questionario originale.

## 5. Soglie

Confermate prima di vedere qualsiasi partita. La prova è superata se valgono tutte:

- almeno quattro persone su cinque finiscono ogni livello;
- domanda 1: almeno «quasi sempre» per quattro persone su cinque, in ogni livello;
- domanda 2: nessun blocco confermato rigiocando la partita. Un solo caso confermato è un errore del controllo dei vicoli ciechi e va corretto;
- domanda 3: nessun «no»;
- domanda 4: almeno «quasi sempre» per quattro persone su cinque, in ogni livello.

Sono solo informative: le domande 5, 6, 7 e 8, e il confronto tra le cadute vere e quelle previste per ogni passaggio.

Con cinque persone un risultato buono non dimostra che vada bene per tutti: esclude i difetti più evidenti.

## 6. Dopo

- I risultati si pubblicano comunque, anche se la prova non è superata.
- La previsione del Critic si confronta con le risposte, domanda per domanda, e con chi risponde sempre allo stesso modo. Solo dove vince, il suo giudizio smette di essere consultivo.
- Le soglie non si toccano. Se risultano sbagliate si cambiano per la prova successiva, con il motivo.
- Una prova si ripete su semi nuovi.
