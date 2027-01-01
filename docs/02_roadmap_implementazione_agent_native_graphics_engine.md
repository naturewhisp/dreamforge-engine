# Roadmap di implementazione
# DreamForge Engine

**Versione:** 2.2 (metodi ripresi da Cymatica e Aura)
**Data:** 2026-12-27

Le durate sono stime indicative per una persona, ricavate in parte dalla versione 1.0 e non ancora verificate. Alla fine di ogni milestone vanno corrette con i tempi reali.

---

## 1. Percorso

| Milestone | Risultato | Durata stimata | Tipo |
|---|---|---:|---|
| **M0** | Contratti e verificatore geometrico | 2-3 settimane | necessaria |
| **M1** | Livello giocabile e ciclo completo, con agenti simulati | 3-5 settimane | necessaria |
| **M2** | Primo agente reale su modello locale, che progetta livelli | 2-4 settimane | necessaria |
| **M3** | Studio autonomo: da una frase a un livello giocabile, in 8 ore di lavoro senza interventi, anche in più sessioni | 5-8 settimane | necessaria, **MVP** |
| **M4** | Ciclo dream: lo studio migliora da un livello all'altro | 4-6 settimane | necessaria |
| **M5** | Adapter LoRA | da stimare dopo M4 | opzionale |
| **M6** | Engine nativo in Rust | 6-10 settimane | opzionale |
| **M7** | MCP e A2A | da stimare dopo M4 | opzionale |
| **M8** | Dai giochi noti a un genere nuovo, per gradini | da stimare dopo M4 | meta finale |

Fino all'MVP servono 12-20 settimane. Con il ciclo dream, 16-26. La versione 2.0 ne stimava 10-16 e 14-22 per arrivare a scene statiche.

**Perché l'MVP è M3.** L'idea del progetto è uno studio che lavora da solo. Un livello progettato sotto gli occhi di una persona dimostra solo la fattibilità tecnica.

**Che cosa si può fare senza la workstation.** M0 e M1 si sviluppano su qualsiasi computer, perché non serve un modello AI. Le misure di VRAM e tutto ciò che riguarda M2 e successive richiedono la macchina Windows con la GPU.

---

## 2. M0: contratti e verificatore

**Stato al 2026-12-27:** completata, tranne la misura della VRAM a riposo sulla workstation. Dettagli in `06_risultati_m0.md`.

**Obiettivo:** poter dire con certezza, senza AI e senza rendering, se una scena è corretta.

**Attività**

1. Creare la struttura del repository.
2. Scrivere i JSON Schema di `04_contratti_dati.md` con esempi validi e non validi.
3. Implementare hash dello stato, applicazione dei delta e funzione `place_on_surface`.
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

## 3. M1: livello giocabile e ciclo completo, con agenti simulati

**Obiettivo:** avere un gioco vero e un ciclo che lo migliora, usando regole programmate al posto del modello. Così i problemi del sistema restano separati da quelli dell'AI.

### M1a: livello giocabile

**Stato al 2026-12-27:** completata. Dettagli in `07_risultati_m1a.md`.

1. Contratti `GameConcept` e `Level`.
2. Simulazione a passo fisso, uguale nel browser e nei test.
3. Giocatore simulato: prova di completabilità e misura della difficoltà.
4. Scheda di valutazione e miglioramento a scatto unico.
5. Progettista senza AI, che farà da termine di paragone.
6. Pagina giocabile da telefono e computer.

### M1b: ciclo completo

**Stato al 2026-12-27:** attività concluse. Resta un criterio di uscita, la misura della VRAM sulla workstation. Dettagli in `09_risultati_m1b.md`.

1. ✔ Kernel con regole `R`, `K` e `Q`, ognuna coperta da un test.
2. ✔ Database SQLite, registro degli eventi, ripresa e ripetizione.
3. ✔ Snapshot con le passate `rgb`, `depth`, `entity_id`: tre viste per una scena, fino a sette per un livello. Il Critic li riceve dal kernel.
4. ✔ Critic simulato, che approva o rifiuta a comando.
5. ✔ Il progettista consegna delta, e non livelli interi, come farà l'agente vero.
6. ✔ Controllo `visibility` e funzione `resolve_penetration`.
7. ✔ Partenze multiple: più cicli da semi diversi, si tiene il migliore.
8. ✔ Controllo dei vicoli ciechi, bloccante, provato anche su livelli casuali con risposta nota.
9. ✔ Protocollo delle prove con persone: livelli riservati, domande e soglie fissate prima (`08_protocollo_prove.md`), confermato.
10. ✔ Raccolta delle partite di persone, solo in locale: tempo, cadute, punto di abbandono. Ogni partita si rigioca identica.

**Criteri di uscita**

- tutte le regole esercitate almeno una volta dai test;
- 200 proposte consecutive senza crash;
- ripetizione del registro con stato finale identico;
- interruzione forzata a metà e ripresa senza perdita di dati;
- nessun vicolo cieco mancato e nessun falso allarme sui livelli casuali;
- renderer entro 0,8 GB di VRAM sulla workstation (**da misurare**).

---

## 4. M2: primo agente reale

**Obiettivo:** un solo agente, con verificatore e giocatore simulato, che progetta e corregge livelli. È il termine di paragone per la squadra.

**Attività**

1. Collegare il server locale con uscite vincolate allo schema, partendo dalla configurazione di Aura (specifica, §6.3).
2. Confrontare `local_main` e `local_alt` sugli stessi compiti.
3. Etichettare a mano circa 100 snapshot per luce, occlusione, composizione e aderenza alla richiesta.
4. Misurare l'accordo del Critic su quel set, con una e con tre viste, con e senza `entity_id`.
5. Misurare VRAM, RAM e tempi per contesti da 8k, 16k e 32k, **con le immagini**: è la parte che le misure di Aura non coprono. Due volte: a desktop vuoto e **con i programmi di tutti i giorni aperti**, perché non c'è una macchina dedicata (ADR-043). Il profilo del modello scende se la memoria manca e risale quando torna; quando lo studio lascia il computer, il modello si scarica. I tempi massimi delle chiamate si ricavano dalla velocità misurata in quel momento: un PC occupato è lento, non guasto.
6. I trenta compiti fissi: `train` e `validation` pronti ([`11`](11_compiti_m2.md)), con la regola per scegliere il modello. Resta da creare `holdout` sulla workstation, con un comando.
7. Far guardare e ascoltare la partita al Critic (ADR-022). Il registratore è pronto: `npm run film`. Resta da confrontare viste ferme, video intero, striscia muta e striscia con audio. Primo caso di prova: i tre difetti del 2026-12-28, ancora presenti nella pagina del commit `c62ef5a`.
8. Far prevedere all'agente l'esito di ogni prova prima di simularla, e registrare l'errore (ADR-023). Costa un campo in più e raccoglie il materiale per M4 fin dal primo sogno.
9. Far prevedere al Critic, prima della prova con persone, che cosa risponderanno e in quale punto si annoieranno (ADR-024).
10. Tenere il documento di design di una pagina e confrontare i risultati con e senza una ricerca scritta prima (ADR-026).
11. Cominciato: su nove partite nuove è 6 a 1 contro, ancora senza verdetto. Giudicare su partite nuove il giocatore con limiti umani ([ricerca 006](ricerche/006_un_giocatore_che_vede.md), ADR-044), che prende il posto di quello smentito su dove si cade: finché non batte «si cade ugualmente dappertutto» nessuna modifica si giustifica solo con lui (ADR-032). Il secondo parere sui livelli «impossibili» è già collegato. Poi controllare ogni svolta su schermo verticale; poi far giocare l'agente a passi, con il gioco fermo mentre pensa (ADR-029).
12. Una o due skill per ruolo, scelte dal kernel e scritte nel registro (ADR-045). Restano se, sugli stessi compiti, il modello locale lavora meglio con che senza.
13. Il Producer: trasformare una frase della persona in una delle cinque cose di ADR-040. Esame: i messaggi veri di questo progetto e ciò che ne è nato.
14. Inclinazione: `telecamera_001` è finita, resta 27°, ma tempo, cadute e preferenza dicono 36° (ipotesi V5, da provare con una misura migliore). Poi svolte in verticale e un livello costruito a battiti ([ricerca 005](ricerche/005_vista_e_ritmo.md), ipotesi V2 e M1). Poi la telecamera che all'atterraggio si gira da sola verso la meta dopo: chi gioca la gira a mano di continuo (ricerca 006, ipotesi V3).

**Criteri di uscita**

- picco VRAM entro 10,5 GB;
- almeno 80% dei delta applicabili al primo tentativo;
- confronto con il progettista senza AI, a parità di tentativi: l'agente deve ottenere voti migliori, altrimenti si rivedono prompt e modello;
- voti confrontati con il parere di almeno cinque persone che hanno giocato, secondo il protocollo di `08`;
- prestazioni del singolo agente registrate, con la loro variabilità;
- decisione documentata sul modello e sulle viste;
- decisione documentata sul Critic: se il suo accordo con le etichette non supera quello di chi risponde sempre "approvato", diventa consultivo.

---

## 5. M3: squadra autonoma (MVP)

**Obiettivo:** scrivere una frase, lasciar lavorare lo studio nelle ore in cui il computer è acceso, e trovare un livello giocabile, verificato e spiegato.

**Attività**

1. Mandato, coda di mandati e report. La plancia c'è già (ADR-041): vi si aggiunge la conversazione con il Producer, per far nascere un progetto senza scrivere file.
2. Studio del concept: almeno tre interpretazioni, una scelta motivata, un `GameConcept`.
3. Ruoli Director, Architect e Critic con viste e permessi distinti. L'Architect lavora per discipline: livello, meccaniche, aspetto, suono.
4. Aspetto e suono come parti del contratto, con almeno un controllo misurabile ciascuno, per esempio il contrasto tra piattaforme e sfondo.
5. Kernel completo: budget, compiti parcheggiati, cambio di strategia, arresto ordinato.
6. Decisioni strategiche con alternative registrate.
7. Controllo `stability` con simulazione Rapier. Se si aggiungono pericoli in movimento, controllo del tempo di reazione (specifica, §5.4).
8. Processi e account separati.
9. Prove di guasto: modello che non risponde, disco pieno, uscita non valida, memoria insufficiente.
10. Confronto tra squadra e singolo agente sulla lista fissa, a parità di budget.

**Criteri di uscita: definizione dell'MVP**

- da una frase il sistema ricava da solo concept, compiti e criteri;
- ogni livello consegnato si può finire, con la registrazione che lo dimostra;
- ogni versione accettata è migliore della precedente, con voto finale rimisurato;
- 8 ore di lavoro in più sessioni, con il computer spento almeno una volta in mezzo, anche con più mandati in coda: zero interventi, zero crash, niente da rifare;
- almeno due di quelle ore **mentre il computer è usato per altro**: chi lo usa non nota rallentamenti, e il lavoro procede o aspetta da solo;
- almeno 70% dei compiti della lista fissa accettati senza riserva;
- al massimo 5 accettazioni sbagliate su 100 riviste a campione;
- ogni decisione ricostruibile dal registro;
- confronto squadra contro singolo agente pubblicato nel report, **qualunque sia l'esito**.

Se la squadra non batte il singolo agente, si tiene la configurazione più semplice e si riduce il numero di ruoli. L'autonomia resta: cambia solo chi la esercita.

---

## 6. M4: ciclo dream

**Obiettivo:** a parità di tentativi, lo studio progetta livelli migliori rispetto all'esecuzione precedente.

**Attività**

1. Misurare di nuovo la variabilità, con la configurazione uscita da M3.
2. Tarare il ritmo tra sviluppo e apprendimento (ADR-043), a parità di tempo totale. Dreamer: rispondere alla domanda di ogni fase, rivivere le sorprese, variarle, immaginare soluzioni (ADR-025); diagnosi degli errori e lezioni. Si confronta la notte con e senza sogni strani, e si tengono solo se servono.
3. Ricette: sequenze di operazioni del contratto che si riusano. E skill affinate a forza di prove, con e senza (ADR-045).
4. Controlli dichiarativi proposti dagli agenti.
5. Challenger contro il verificatore.
6. Evoluzione dei prompt, in gara con gli altri metodi adatti a ciò che si impara (ADR-027).
7. Promozione, scarto e ritorno indietro automatici.
8. Un secondo gioco, progettato due volte: con e senza le lezioni del primo (ADR-028).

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
- Il training si salva di continuo e si riprende: si fa a pezzi, quando il computer è libero (ADR-043). Se così non finisce mai, una macchina a noleggio per quelle ore, solo se la persona lo decide.
- Batch 1, gradient accumulation, gradient checkpointing, sequenze limitate.
- Prima di iniziare, verificare che il modello scelto sia addestrabile entro 12 GB.
- **Uscita:** stesso criterio di promozione del ciclo dream, con adapter disattivabile.

### M6: engine nativo

**Condizione:** una delle soglie dell'ADR-003.

- **Uscita:** supera la stessa suite di conformità dell'engine web e risolve il problema che ha motivato il passaggio.

### M7: MCP e A2A

**Condizione:** esiste un caso d'uso concreto. Il primo candidato è il Ricercatore, che ha bisogno della rete e quindi sta fuori (ADR-005, ADR-026); poi uno scambio con Cymatica o Aura.

- **Uscita:** funzioni disattivabili senza effetti sul ciclo principale, contenuti ricevuti trattati come dati non fidati.

---

## 8. M8: un genere nuovo, per gradini

**Obiettivo:** gestire giochi molto più complessi e, in cima, inventare un genere. Parte quando M4 è superato.

È la meta finale, indicata dal responsabile del progetto. Prove e fonti sono nella [ricerca 007](ricerche/007_inventare_un_genere.md). **Ogni gradino chiede una cosa che il precedente non ha dimostrato.**

**Attività**

1. G1: un secondo gioco, di un genere noto diverso dai salti, fatto dalla squadra. Può essere quello del punto 8 di M4.
2. G2: un incrocio di due generi.
3. G3: una regola mai vista, in un gioco piccolo.
4. G4: un genere, cioè più giochi diversi sulla stessa regola.

**Criteri di uscita**

- G1: nessuno ha toccato a mano motore e metodo; regole, vista e mosse le hanno scritte gli agenti dentro il progetto; il giocatore senza limiti lo finisce, i quattro giocatori arrivano nell'ordine della loro bravura, una persona lo gioca fino in fondo;
- G2: servono tutti e due i generi: tolto uno, si gioca in un altro modo;
- G3: il Ricercatore non trova la regola altrove; tolta la regola cambia il modo di giocare; la bravura conta; più persone la capiscono senza spiegazioni e vogliono rigiocare;
- G4: almeno tre giochi diversi stanno in piedi sulla stessa regola. Che altri la riprendano non dipende da noi, e non si può promettere.

**G1 è il più importante:** dice se DreamForge è un generatore o una fabbrica di giochi di salti.

**Che cosa serve prima di G1.** Le regole di un gioco devono stare nel progetto e non nel motore, ed essere scritte dagli agenti in modo isolato. Oggi gli agenti possono solo proporre modifiche dichiarative (`04`, §10): è una scelta di sicurezza, e cambiarla chiede una decisione a parte.

---

## 9. Rischi principali

| Rischio | Segnale | Risposta |
|---|---|---|
| Il modello locale è troppo debole per pianificare | molti compiti parcheggiati in M2 | più skill, compiti più piccoli, altro modello |
| Il Critic non è affidabile | basso accordo in M2 | ruolo consultivo, più controlli misurabili |
| La squadra costa più di quanto rende | confronto in M3 | meno ruoli |
| Il sistema impara a ingannare i controlli | `validation` sale, `holdout` no | scarto, nuovi casi dal Challenger |
| La VRAM non basta | crescita della memoria condivisa | contesto ridotto, profilo leggero |
| Chromium instabile su esecuzioni lunghe | crash in M1 o M3 | riavvio periodico del renderer, poi M6 |
| I voti salgono ma il livello annoia | partite di prova in M2 | correggere gli aspetti misurati, dare più peso al Critic |
| Il ciclo si ferma presto | molti `Q3` e `Q4` di fila | partenze multiple, modifiche più ampie |
| Il progetto si allarga | lavoro su M5, M6, M7 o M8 prima di M3 | rileggere §10 |

---

## 10. Ordine delle priorità

1. Un livello piccolo e giocabile prima di uno grande.
2. Verificatore e giocatore simulato prima del critic visivo.
3. Agente simulato prima del modello vero.
4. Un agente prima della squadra.
5. Autonomia prima dell'apprendimento.
6. Lezioni e prompt prima del training.
7. Misure prima di qualsiasi riscrittura.

---

## 11. Corrispondenza con la versione 1.0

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
