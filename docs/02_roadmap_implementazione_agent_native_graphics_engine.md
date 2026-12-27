# Roadmap di implementazione
# DreamForge Engine

**Versione:** 2.0 (sostituisce la 1.0 del 2026-06-03)
**Data:** 2026-12-27

Le durate sono stime indicative per una persona, ricavate in parte dalla versione 1.0 e non ancora verificate. Alla fine di ogni milestone vanno corrette con i tempi reali.

---

## 1. Percorso

| Milestone | Risultato | Durata stimata | Tipo |
|---|---|---:|---|
| **M0** | Contratti e verificatore geometrico | 2-3 settimane | necessaria |
| **M1** | Engine web e ciclo completo con agenti simulati | 2-3 settimane | necessaria |
| **M2** | Primo agente reale su modello locale | 2-4 settimane | necessaria |
| **M3** | Squadra autonoma: 8 ore senza interventi | 4-6 settimane | necessaria, **MVP** |
| **M4** | Ciclo dream: lezioni, skill, controlli, prompt | 4-6 settimane | necessaria |
| **M5** | Adapter LoRA | da stimare dopo M4 | opzionale |
| **M6** | Engine nativo in Rust | 6-10 settimane | opzionale |
| **M7** | MCP e A2A | da stimare dopo M4 | opzionale |

Fino all'MVP servono 10-16 settimane. Con il ciclo dream, 14-22.

**Perché l'MVP è M3.** L'idea del progetto è l'autonomia. Un ciclo che corregge scene sotto gli occhi di una persona dimostra solo la fattibilità tecnica.

**Che cosa si può fare senza la workstation.** M0 e M1 si sviluppano su qualsiasi computer, perché non serve un modello AI. Le misure di VRAM e tutto ciò che riguarda M2 e successive richiedono la macchina Windows con la GPU.

---

## 2. M0: contratti e verificatore

**Stato al 2026-12-27:** sviluppo completato, mancano le verifiche su Windows. Dettagli in `06_risultati_m0.md`.

**Obiettivo:** poter dire con certezza, senza AI e senza rendering, se una scena è corretta.

**Attività**

1. Creare la struttura del repository.
2. Scrivere i JSON Schema di `04_contratti_dati.md` con esempi validi e non validi.
3. Implementare hash dello stato, applicazione dei delta e skill `place_on_surface`.
4. Implementare i controlli `schema`, `bounds`, `class`, `support`, `penetration`, `scale`, con l'origine dei difetti.
5. Creare il catalogo con una ventina di classi: dimensioni e appoggi ammessi.
6. Creare il set sintetico: 20 scene di base, ognuna in versione corretta e con errori inseriti in modo programmato. Dieci servono a calibrare le tolleranze, dieci solo a verificare.
7. Scrivere lo strumento di misura della VRAM e registrare la base a riposo sulla workstation.
8. Dedicare al massimo due giorni alla prova Blender prevista dall'ADR-011.

**Casi minimi**

- cubo su piano, corretto;
- sfera sospesa;
- due cubi compenetrati;
- sedia alta tre metri;
- lampadario fissato al soffitto, che deve risultare **corretto**;
- sedia sospesa dichiarata con `support: none`, che deve risultare **errata**;
- scena con due errori, corretti uno alla volta;
- classe sconosciuta, che deve dare `pass_with_unknowns`;
- riferimento a un'entità inesistente;
- delta con base superata.

Il caso "luce errata" della versione 1.0 passa a M2: dipende dal giudizio visivo.

**Criteri di uscita**

- verificatore corretto sul 100% delle dieci scene di verifica, senza falsi allarmi;
- hash identici su Windows e Linux;
- applicare due volte lo stesso delta alla stessa base dà lo stesso hash;
- base della VRAM registrata.

Il JSON Schema dei controlli dichiarativi si scrive in M4, quando si fissa l'elenco dei predicati.

---

## 3. M1: engine web con agenti simulati

**Obiettivo:** far girare l'intero ciclo con risposte programmate al posto del modello, per separare i problemi del sistema da quelli dell'AI.

**Attività**

1. Renderer Three.js headless con le passate `rgb`, `depth`, `entity_id`.
2. Tre viste per snapshot, due generate dall'engine.
3. Controllo `visibility` e skill `resolve_penetration`.
4. Database SQLite e registro degli eventi.
5. Profilo `mock`: un Architect che sbaglia in modo programmato e poi corregge, un Critic che approva o rifiuta a comando.
6. Regole `R1`-`R7`, gestione dei ruoli che non rispondono e regole `K1`-`K8`, ognuna coperta da un test.
7. Ripetizione di un'esecuzione a partire dal registro.

**Criteri di uscita**

- tutte le regole esercitate almeno una volta dai test;
- 200 compiti simulati consecutivi senza crash;
- ripetizione del registro con stato finale identico;
- interruzione forzata a metà e ripresa senza perdita di dati;
- renderer entro 0,8 GB di VRAM sulla workstation.

---

## 4. M2: primo agente reale

**Obiettivo:** un solo agente, con il verificatore, che costruisce e corregge scene. È il termine di paragone per tutto ciò che segue.

**Attività**

1. Collegare il server locale con uscite vincolate allo schema.
2. Confrontare `local_main` e `local_alt` sugli stessi compiti.
3. Etichettare a mano circa 100 snapshot per luce, occlusione, composizione e aderenza alla richiesta.
4. Misurare l'accordo del Critic su quel set, con una e con tre viste, con e senza `entity_id`.
5. Misurare VRAM, RAM e tempi per contesti da 8k, 16k e 32k.
6. Creare le suite `train`, `validation` e `holdout`, più la lista fissa di circa 30 compiti per i confronti.

**Criteri di uscita**

- picco VRAM entro 10,5 GB;
- almeno 80% dei delta applicabili al primo tentativo;
- prestazioni del singolo agente registrate, con la loro variabilità;
- decisione documentata sul modello e sulle viste;
- decisione documentata sul Critic: se il suo accordo con le etichette non supera quello di chi risponde sempre "approvato", diventa consultivo.

---

## 5. M3: squadra autonoma (MVP)

**Obiettivo:** dare una missione la sera e trovare al mattino un risultato verificato e spiegato.

**Attività**

1. Mandato, coda di mandati e report.
2. Ruoli Director, Architect e Critic con viste e permessi distinti.
3. Kernel completo: budget, compiti parcheggiati, cambio di strategia, arresto ordinato.
4. Decisioni strategiche con alternative registrate.
5. Controllo `stability` con simulazione Rapier.
6. Processi e account separati.
7. Prove di guasto: modello che non risponde, disco pieno, uscita non valida, memoria insufficiente.
8. Confronto tra squadra e singolo agente sulla lista fissa, a parità di budget.

**Criteri di uscita: definizione dell'MVP**

- da una missione di una frase il sistema definisce da solo compiti e criteri;
- 8 ore di esecuzione continua, anche con più mandati in coda, zero interventi, zero crash;
- almeno 70% dei compiti della lista fissa accettati senza riserva;
- al massimo 5 accettazioni sbagliate su 100 riviste a campione;
- ogni decisione ricostruibile dal registro;
- confronto squadra contro singolo agente pubblicato nel report, **qualunque sia l'esito**.

Se la squadra non batte il singolo agente, si tiene la configurazione più semplice e si riduce il numero di ruoli. L'autonomia resta: cambia solo chi la esercita.

---

## 6. M4: ciclo dream

**Obiettivo:** il sistema migliora da un'esecuzione all'altra, in modo misurabile.

**Attività**

1. Misurare di nuovo la variabilità, con la configurazione uscita da M3.
2. Dreamer: diagnosi degli errori e lezioni.
3. Libreria di skill composte da operazioni del contratto.
4. Controlli dichiarativi proposti dagli agenti.
5. Challenger contro il verificatore.
6. Evoluzione dei prompt.
7. Promozione, scarto e ritorno indietro automatici.

**Criteri di uscita**

- tre cicli consecutivi eseguiti senza interventi;
- almeno una promozione avvenuta con le regole `P1` o `P2`;
- dal primo all'ultimo ciclo, risultato su `holdout` migliorato oltre la soglia di rumore;
- nessun caso della suite deterministica con esito cambiato;
- ritorno alla versione precedente provato davvero, non solo previsto.

---

## 7. Milestone opzionali

Ognuna parte solo se la sua condizione è soddisfatta.

### M5: adapter LoRA

**Condizione:** lezioni, skill e prompt non migliorano più, e ci sono almeno 1.000 transizioni accettate, varie, e un numero paragonabile di tentativi falliti.

- Engine e inferenza spenti durante il training.
- Batch 1, gradient accumulation, gradient checkpointing, sequenze limitate.
- Prima di iniziare, verificare che il modello scelto sia addestrabile entro 12 GB.
- **Uscita:** stesso criterio di promozione del ciclo dream, con adapter disattivabile.

### M6: engine nativo

**Condizione:** una delle soglie dell'ADR-003.

- **Uscita:** supera la stessa suite di conformità dell'engine web e risolve il problema che ha motivato il passaggio.

### M7: MCP e A2A

**Condizione:** esiste un caso d'uso concreto, per esempio leggere le scene da un altro strumento o richiedere asset esterni.

- **Uscita:** funzioni disattivabili senza effetti sul ciclo principale, contenuti ricevuti trattati come dati non fidati.

---

## 8. Rischi principali

| Rischio | Segnale | Risposta |
|---|---|---|
| Il modello locale è troppo debole per pianificare | molti compiti parcheggiati in M2 | più skill, compiti più piccoli, altro modello |
| Il Critic non è affidabile | basso accordo in M2 | ruolo consultivo, più controlli misurabili |
| La squadra costa più di quanto rende | confronto in M3 | meno ruoli |
| Il sistema impara a ingannare i controlli | `validation` sale, `holdout` no | scarto, nuovi casi dal Challenger |
| La VRAM non basta | crescita della memoria condivisa | contesto ridotto, profilo leggero |
| Chromium instabile su esecuzioni lunghe | crash in M1 o M3 | riavvio periodico del renderer, poi M6 |
| Il progetto si allarga | lavoro su M5, M6 o M7 prima di M3 | rileggere §9 |

---

## 9. Ordine delle priorità

1. Verificatore prima del critic visivo.
2. Agente simulato prima del modello vero.
3. Un agente prima della squadra.
4. Autonomia prima dell'apprendimento.
5. Lezioni e prompt prima del training.
6. Misure prima di qualsiasi riscrittura.

---

## 10. Corrispondenza con la versione 1.0

| Fase 1.0 | Dove è finita |
|---|---|
| 0 Preparazione | M0, con il verificatore aggiunto |
| 1 MVP web | M1 e M2 |
| 2 Contratti stabili | M0, poi versionamento continuo |
| 3 Engine nativo | M6, ora opzionale |
| 4 Agent runtime locale | M2 e M3 |
| 5 Skill geometriche | anticipate a M0 e M1 |
| 6 MCP | M7, opzionale |
| 7 Dataset e regressione | suite in M2, dati raccolti da M1 in poi |
| 8 Training LoRA | M5, opzionale |
| 9 A2A | M7, opzionale |
