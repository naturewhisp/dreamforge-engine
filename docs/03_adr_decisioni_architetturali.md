# ADR: decisioni architetturali
# DreamForge Engine

**Versione:** 2.2
**Data:** 2026-12-27

Gli ADR da 001 a 008 risalgono al 2026-06-03 e sono stati rivisti il 2026-12-27. Quelli da 009 in poi sono nuovi.

**Stati:** *Accettata*, *Proposta* (da confermare), *Sostituita*. Il 2026-12-27 il responsabile del progetto ha confermato le decisioni da 001 a 021, il 2026-12-28 la 022 e la 023.

| ADR | Titolo | Stato |
|---|---|---|
| 001 | Monorepo modulare | Accettata |
| 002 | Implementazione web prima di quella nativa | Accettata |
| 003 | Engine nativo in Rust solo se le misure lo giustificano | Accettata, modifica la 1.0 |
| 004 | MCP fuori dal percorso real-time | Accettata, aggiornata |
| 005 | A2A solo dopo l'MVP | Accettata, aggiornata |
| 006 | Zero-copy GPU non richiesto | Accettata |
| 007 | Uscite strutturate, niente chain-of-thought | Accettata, estesa |
| 008 | Training LoRA dopo dati e suite | Accettata, aggiornata |
| 009 | Autonomia completa entro un mandato | Accettata |
| 010 | Il verificatore deterministico è l'arbitro | Accettata |
| 011 | Engine proprio, non Blender o Godot | Accettata, confermata dalla prova in M0 |
| 012 | Lavagna e kernel, niente dialogo tra agenti | Accettata |
| 013 | Un modello, più ruoli, nessun voto | Accettata |
| 014 | Apprendimento a livelli con suite riservata | Accettata |
| 015 | Il risultato è un livello giocabile | Accettata |
| 016 | Miglioramento progressivo a scatto unico | Accettata |
| 017 | La completabilità si dimostra giocando | Accettata, estesa dalla 018 |
| 018 | Un vicolo cieco blocca il livello | Accettata |
| 019 | Un solo processo per il modello, E4B Q6_K come ripiego | Accettata |
| 020 | Prove con persone a regole fissate prima | Accettata |
| 021 | Il registro degli eventi è l'unica fonte | Accettata |
| 022 | Il Critic guarda la partita, non solo la scena | Accettata |
| 023 | Si salvano le ricette, si impara dalle sorprese | Accettata |
| 024 | Il gusto è una previsione da verificare con le persone | Accettata |
| 025 | Il sogno propone, il risveglio verifica | Accettata |
| 026 | Uno studio completo: ricerca, design vivo, valutatori | Accettata |
| 027 | Il metodo di apprendimento si sceglie con una gara | Accettata |
| 028 | La documentazione è la memoria, e passa da un gioco al successivo | Accettata |
| 029 | Gli agenti giocano: tre giocatori e una persona | Accettata |
| 030 | DreamForge è il generatore, i giochi sono prodotti | Accettata |
| 031 | Gli altri progetti offrono servizi, a cominciare dalla musica | Accettata |
| 032 | Il metodo si corregge dopo la prova su sé stesso | Accettata |
| 033 | Il metodo si controlla mentre si usa | Accettata |
| 034 | Fermare e riprendere una sessione di agenti | Accettata |
| 035 | Metodo generale, regole proprie di ogni progetto | Accettata |
| 036 | Uno standard per far nascere le regole | Accettata |
| 037 | Gare su macchine a noleggio, gratis quando si può | Accettata |
| 038 | Una gara vinta si adotta, ma si conferma solo con una rivincita | Accettata |
| 039 | Prima di dire «difficile», guardare che cosa si poteva percepire | Accettata |
| 040 | La squadra ascolta sempre e non aspetta mai | Accettata, corregge la 009 |
| 041 | La plancia, un posto solo per vedere e guidare lo studio | Accettata |
| 042 | Quando si crea, quando si sogna, quando ci si ferma | Accettata, corretta dalla 043 |
| 043 | Si impara quando c'è qualcosa da imparare, e si lascia il computer a chi lo usa | Accettata |
| 044 | Il gioco gioca sé stesso, con limiti umani | Accettata |
| 045 | Le skill insegnano, il kernel governa | Accettata |

---

## ADR-001: monorepo modulare

**Stato:** Accettata.

**Contesto.** Engine e agenti hanno cicli di sviluppo diversi, ma condividono i contratti.

**Decisione.** Un solo repository con `contracts/`, `engine-core/`, `agent-runtime/`, `examples/`, `benchmarks/`, `tools/`, `docs/`.

**Conseguenze.** Refactoring rapido e contratti sempre allineati. Serve disciplina: `engine-core` non importa mai codice da `agent-runtime`, e un test automatico lo controlla.

**Revisione 2026-12.** Allineato l'elenco delle cartelle, che differiva tra ADR, roadmap e `AGENTS.md`.

---

## ADR-002: implementazione web prima di quella nativa

**Stato:** Accettata.

**Contesto.** Partire da un motore nativo sposta lo sforzo su GPU e strumenti prima di sapere se il ciclo agentico funziona.

**Decisione.** TypeScript, Three.js, Chromium headless con Playwright e Rapier in versione deterministica, in `engine-core/web/`.

**Conseguenze.** Sviluppo rapido e facile da ispezionare. In cambio si accettano il peso del browser e un controllo minore sulla memoria.

**Revisione 2026-12.** Scelto Three.js, prima in alternativa a Babylon.js: serve una sola libreria e per primitive e passate diagnostiche entrambe basterebbero. Aggiunto Rapier.

**Revisione M1b.** Gli snapshot usano il Chrome o l'Edge già installato, o l'eseguibile indicato in `DREAMFORGE_BROWSER`. Due dipendenze in più, solo per chi disegna: `playwright-core`, che comanda il browser senza scaricarne uno, ed `esbuild`, che prepara il codice della pagina. Il resto dell'engine continua a funzionare senza browser.

---

## ADR-003: engine nativo solo se le misure lo giustificano

**Stato:** Accettata. Modifica la versione 1.0, che prevedeva comunque il passaggio a Rust.

**Contesto.** L'engine nativo costa 6-10 settimane. Ogni passo del ciclo include una o più chiamate al modello, che durano secondi; una scena di poche primitive a 512 x 512 dovrebbe richiederne una frazione. È un'ipotesi ragionevole, non ancora misurata.

**Decisione.** Si passa a Rust con `wgpu` se, dopo M3, è vera almeno una condizione (*valori iniziali*):

- rendering e verifica occupano più del 20% del tempo medio di un ciclo, su almeno 200 compiti;
- il renderer web supera stabilmente 0,8 GB di VRAM;
- Chromium è causa di instabilità non risolvibile con riavvii periodici;
- il progetto richiede una distribuzione senza browser.

**Alternative.** C++ (più rischi sulla memoria), Zig (ecosistema grafico meno maturo), C# (meno adatto a basso livello).

**Conseguenze.** Si risparmiano settimane se il problema non esiste. Il rischio di riscrittura è contenuto da contratti stabili, suite di conformità e uso di Rapier in entrambe le versioni.

**Nota.** In Rust si usa direttamente `wgpu`. `wgpu-native`, citato nella 1.0, ne è l'interfaccia per il linguaggio C.

---

## ADR-004: MCP fuori dal percorso real-time

**Stato:** Accettata, aggiornata.

**Decisione.** MCP è facoltativo e serve a esporre scene, documentazione e telemetria ad altri strumenti. Il ciclo principale usa chiamate dirette o stdio.

**Revisione 2026-12.**

- Riferimento aggiornato alla revisione 2026-07-28, senza sessioni né handshake [F19].
- Definito "real-time": solo rendering e simulazione dentro l'engine.
- HTTP su loopback è ammesso tra kernel e server del modello.

---

## ADR-005: A2A solo dopo l'MVP

**Stato:** Accettata, aggiornata.

**Decisione.** La federazione con agenti esterni è rimandata a M7. Fino ad allora il sistema funziona completamente offline.

**Revisione 2026-12.** A2A ha ora una versione 1.0 stabile [F20], quindi cade il rischio di un protocollo immaturo. Restano validi gli altri motivi: rete, autenticazione e contenuti non fidati dentro un sistema senza supervisione.

La cooperazione tra gli agenti **interni** non usa A2A (ADR-012).

**Revisione 2026-12-30.** Il responsabile del progetto è interessato ad A2A. Il protocollo è alla 1.0.1 e da agosto 2026 sta nella stessa fondazione di MCP [F43]. C'è ora un primo caso d'uso concreto: il **Ricercatore** (ADR-026) ha bisogno della rete, che gli agenti interni non devono avere. È il candidato naturale a stare fuori ed essere chiamato con A2A. Un secondo caso è lo scambio tra progetti dello stesso autore: DreamForge chiede una musica a Cymatica, o un personaggio ad Aura.

- **Fuori sì, dentro no.** Dentro c'è un solo modello, che lavora a turno su uno stato condiviso: un protocollo di rete aggiungerebbe messaggi senza aggiungere informazione.
- **A2A dice chi sa fare un compito, non che cosa gli è permesso.** Uno studio sui protocolli rileva che nessuno dei tre esaminati descrive le regole di governo [F43]. Permessi, budget e verifica restano del kernel.
- **Ci si prepara a costo quasi nullo:** ogni ruolo ha una scheda con nome, competenze, ingressi, formato di uscita e permessi, scritta in modo da poter diventare una Agent Card. Così un ruolo può uscire senza essere riscritto.

---

## ADR-006: zero-copy GPU non richiesto

**Stato:** Accettata.

**Decisione.** Le immagini passano come PNG su disco o buffer in RAM. La condivisione diretta di memoria GPU resta ricerca.

**Conseguenze.** Con pochi snapshot per ciclo e chiamate al modello di secondi, il costo della copia è trascurabile. Da riconsiderare solo se le misure dicono altro.

---

## ADR-007: uscite strutturate, niente chain-of-thought

**Stato:** Accettata, estesa a tutti i ruoli.

**Decisione.** Ogni ruolo produce JSON vincolato al proprio schema, con motivazioni brevi. Il ragionamento interno del modello, se attivo, non viene salvato né passato ad altri ruoli.

**Conseguenze.** Uscite utilizzabili dal codice e meno token. Il Critic non vede l'intento dichiarato dall'Architect, quindi non ne viene influenzato.

**Da misurare in M2.** Se attivare il ragionamento interno prima dell'uscita vincolata migliora i risultati abbastanza da giustificarne il tempo.

---

## ADR-008: training LoRA dopo dati e suite

**Stato:** Accettata, aggiornata.

**Decisione.** Il training parte solo se sono soddisfatte le condizioni di M5. Le etichette di correttezza geometrica vengono dal verificatore, non dal Critic.

**Revisione 2026-12.** Corretta la numerazione: la specifica 1.0 diceva "fase 4", la roadmap "fase 8". Aggiunto il requisito che lezioni, skill e prompt abbiano smesso di migliorare.

**Motivo.** Se il modello etichetta i propri esempi, il training rinforza i suoi errori.

---

## ADR-009: autonomia completa entro un mandato

**Stato:** Accettata. Deriva dall'obiettivo dichiarato del progetto. Corretta da ADR-040: la persona può dare indicazioni in qualsiasi momento.

**Contesto.** Il progetto vuole agenti che cooperano e decidono da soli. I documenti 1.0 descrivevano i ruoli, ma non chi decide, come si chiudono i disaccordi e che cosa succede quando un compito non riesce.

**Decisione.**

- La persona scrive un mandato, può osservare e fermare, legge il report. Non approva passi.
- Autonomia significa che ciascun agente svolge da solo il proprio compito, nel proprio ruolo e con le proprie regole. I vincoli ne fanno parte, non la riducono.
- Tutte le decisioni entro il mandato spettano agli agenti, comprese interpretazione della missione, priorità e rinunce.
- Nessuno stato del sistema prevede l'attesa di una persona: ciò che non si risolve viene parcheggiato.
- Kernel, verificatore, suite riservata, mandato e budget sono inaccessibili agli agenti.

**Alternative.**

- *Approvazione umana dei passi critici:* più prudente, ma contraddice l'obiettivo e ferma il lavoro.
- *Autonomia anche su verificatore e kernel:* esclusa, perché la manipolazione del valutatore è un rischio documentato [F9].

**Conseguenze.** Servono budget, arresti automatici, registro completo e controllo a campione dopo l'esecuzione. Gli errori non intercettati dai controlli restano nel risultato fino alla revisione: è il costo dell'autonomia, e la metrica sulle accettazioni sbagliate serve a tenerlo sotto controllo.

---

## ADR-010: il verificatore deterministico è l'arbitro

**Stato:** Accettata.

**Contesto.** Nella 1.0 la specifica indicava il motore come arbitro di verità, mentre diagramma e definizione di MVP affidavano l'approvazione al critic visivo.

**Decisione.** Il verificatore geometrico ha diritto di veto e lavora prima del Critic. Il veto riguarda i difetti nuovi, peggiorati o che il compito doveva risolvere; quelli ereditati diventano compiti. Il Critic valuta solo luce, occlusione, composizione e aderenza alla richiesta. I rilievi geometrici non sono ammessi dal suo schema.

**Motivi.** Le grandezze geometriche si calcolano con precisione. I valutatori basati su VLM si sono mostrati instabili nelle scene complesse [F6]. Critic fisico e critic visivo insieme funzionano meglio di ciascuno da solo [F5].

**Conseguenze.** Serve dichiarare l'appoggio previsto di ogni oggetto e un catalogo di classi, con dimensioni e appoggi ammessi. Il catalogo impedisce all'Architect di aggirare il controllo con una dichiarazione di comodo; una classe sconosciuta si accetta solo con riserva. Ciò che non è esprimibile come regola resta esposto agli errori del Critic.

---

## ADR-011: engine proprio, non Blender o Godot

**Stato:** Accettata, confermata dalla prova comparativa in M0.

**Contesto.** La 1.0 non spiegava perché non usare un motore esistente. Nel frattempo sono nati diversi strumenti per far lavorare agenti in 3D, tra cui un server MCP ufficiale per Blender e motori headless pensati per gli agenti [F21].

**Decisione.** Un engine minimo proprio, limitato a primitive, delta, verifica e snapshot.

| Opzione | A favore | Contro |
|---|---|---|
| Engine minimo su Three.js e Rapier | controllo completo di stato, hash e permessi, dipendenze leggere | va scritto e mantenuto |
| Blender headless | maturo, rendering eccellente, molti strumenti | avvio e installazione pesanti, stato ampio e difficile da ridurre a un hash, automazione basata su codice Python |
| Godot headless | motore completo, licenza MIT | orientato ai giochi, formato di scena da adattare |
| Motori 3D nuovi per agenti | obiettivo simile | giovani, interfacce instabili |

**Prova eseguita il 2026-12-27.** Il caso "sedia sospesa" è stato rifatto in Blender 5.3.1 senza interfaccia (`tools/spikes/blender_floating_chair.py`), su Linux e senza GPU.

| Aspetto | Blender | Engine proprio |
|---|---|---|
| Distanza misurata prima e dopo il delta | corretta | corretta |
| Hash dello stato | identico, ma calcolato fuori da Blender | identico |
| Installazione | circa 1 GB | 56 MB, strumenti di sviluppo compresi |
| Avvio | 1,6 s | meno di 0,5 s |
| Immagine 512 x 512 | circa 2 s con Cycles su CPU, ripetibile al pixel | da misurare in M1 |

**Esito: decisione confermata.** Blender funziona, ma delta, hash, permessi e verificatore vanno scritti comunque, quindi non fa risparmiare lavoro in M0. Resta un buon candidato per le immagini finali e un'alternativa credibile se il renderer web di M1 desse problemi.

**Conseguenze.** L'esportazione in glTF permette comunque di usare Blender per immagini finali di qualità.

---

## ADR-012: lavagna e kernel, niente dialogo tra agenti

**Stato:** Accettata.

**Decisione.** Gli agenti cooperano attraverso uno stato condiviso in SQLite. Leggono viste filtrate e consegnano proposte. Un kernel deterministico valida, decide secondo regole scritte ed è l'unico a scrivere.

**Motivi.** Stato sempre valido, tutto rigiocabile, meno testo scambiato tra agenti. Un'architettura di questo tipo ha superato due alternative in un ambiente interattivo [F3]. Il coordinamento centrale contiene la propagazione degli errori meglio di agenti indipendenti [F1].

**Limiti.** Il risultato di [F3] viene da un solo studio, con un solo modello e un ambiente diverso dal nostro. Il kernel è inoltre un punto critico: va tenuto piccolo e molto testato.

---

## ADR-013: un modello, più ruoli, nessun voto

**Stato:** Accettata.

**Decisione.** Tutti i ruoli usano a turno lo stesso modello locale. Le decisioni non si prendono a maggioranza. La variante con un solo agente resta sempre disponibile come confronto.

**Motivi.** 12 GB non bastano per due modelli capaci insieme. Agenti che condividono modello e prove commettono errori correlati, e discutere tra loro non porta prove indipendenti [F8]. Nei compiti sequenziali il coordinamento può peggiorare il risultato [F1].

**Conseguenze.** I ruoli devono guadagnarsi il posto con i dati di M3. Un secondo parere utile richiede un modello di un'altra famiglia, caricato a blocchi.

---

## ADR-014: apprendimento a livelli con suite riservata

**Stato:** Accettata. L'ordine dei metodi è sostituito dall'ADR-027.

**Decisione.** Il ciclo dream prova i miglioramenti in ordine di costo: lezioni, skill, controlli, prompt, infine LoRA. Nulla diventa attivo senza superare le regole di promozione della specifica (§7.4), che tengono conto della variabilità dell'inferenza. Le skill sono composizioni di operazioni del contratto, non codice.

**Motivi.** L'evoluzione dei prompt può superare l'apprendimento per rinforzo con molte meno prove [F12]. I sistemi che si modificano da soli possono perdere sicurezza anche quando i dati usati sono innocui [F10], quindi serve un controllo che non possano vedere.

**Conseguenze.** Miglioramenti più lenti, ma reversibili e dimostrabili. La suite riservata va rinnovata nel tempo.

---

## ADR-015: il risultato è un livello giocabile

**Stato:** Accettata il 2026-12-27.

**Contesto.** I documenti 2.0 portavano a scene statiche. Lo scripting di gioco, citato in una riga della 1.0, era stato tolto perché nessuna fase lo usava. L'obiettivo del progetto è però realizzare giochi.

**Decisione.** Il traguardo è un livello 3D giocabile nel browser, progettato dalla squadra a partire da una frase. Le regole di gioco sono dati, le meccaniche un insieme chiuso nel motore.

**Alternative.**

- *Scene statiche:* più semplici, ma non dimostrano ciò che interessa.
- *Gioco completo:* troppi sistemi insieme, molti dei quali non verificabili.
- *Regole scritte dagli agenti come codice:* massima libertà, ma nessuna garanzia che il livello funzioni.

**Conseguenze.** Servono simulazione, giocatore simulato e nuovi controlli. L'MVP si allunga. Il verificatore di M0 resta la base: un livello è prima di tutto una scena corretta.

---

## ADR-016: miglioramento progressivo a scatto unico

**Stato:** Accettata il 2026-12-27.

**Contesto.** Il miglioramento progressivo deve valere per ogni aspetto. Se si guarda solo il voto totale, un aspetto può peggiorare in silenzio mentre un altro sale.

**Decisione.** Le regole `Q1`-`Q4` della specifica (§4.8), uguali per livelli, skill e prompt. Sono scritte una volta sola, in `agent-runtime/src/ratchet.ts`.

**Conseguenze.** Le versioni non peggiorano mai, e la storia mostra ogni passo. In cambio il ciclo può fermarsi su un massimo locale: si parte quindi da più punti. I voti finali si rimisurano con prove nuove.

---

## ADR-017: la completabilità si dimostra giocando

**Stato:** Accettata il 2026-12-27.

**Decisione.** Un livello è valido solo se esiste una registrazione di comandi che, rigiocata nella stessa simulazione usata dal browser, arriva al traguardo.

**Alternative.** Calcolare salti e distanze con formule è più veloce, ma trascura ostacoli, piattaforme mobili e spinta. Chiedere a un modello non dà garanzie.

**Conseguenze.** La prova è verificabile da chiunque e si può anche guardare. Se il giocatore simulato non trova una strada, il livello è scartato anche quando una persona molto abile ci riuscirebbe: si preferisce un falso allarme a un livello impossibile.

---

## ADR-018: un vicolo cieco blocca il livello

**Stato:** Accettata il 2026-12-27.

**Contesto.** L'ADR-017 dimostra che una strada esiste. Non dice che cosa succede a chi prende quella sbagliata: dopo una caduta si riparte dall'ultima superficie fissa raggiunta, e se da lì non si arriva più al traguardo la partita è persa senza che il gioco lo dica.

**Decisione.** Da ogni superficie fissa raggiungibile deve esistere una strada per il traguardo. Se manca, il livello è bloccato come se fosse impossibile.

**Alternative.** Segnalarlo come voto più basso: un agente potrebbe accettare lo scambio con un voto migliore altrove. Aggiungere un pulsante «ricomincia»: utile, ma nasconde il difetto.

**Conseguenze.** La valutazione costa un po' di più. Restano fuori le superfici che si raggiungono solo per caso: le cerca un vagabondo casuale nelle prove del controllo.

---

## ADR-019: un solo processo per il modello, E4B Q6_K come ripiego

**Stato:** Accettata il 2026-12-27.

**Decisione.** Tutti i ruoli usano lo stesso processo del server locale. Il profilo di ripiego è Gemma 4 E4B in Q6_K, non a 4 bit.

**Motivi.** Misure di Aura sulla stessa classe di scheda [F23]: due processi sullo stesso file non condividono la memoria, e la versione a 4 bit di E4B sbagliava il formato in più della metà delle risposte.

**Conseguenze.** Il ripiego occupa 4.417 MiB. Le misure non comprendono le immagini: vanno rifatte in M2, che può cambiare la scelta.

---

## ADR-020: prove con persone a regole fissate prima

**Stato:** Accettata il 2026-12-27.

**Contesto.** I voti misurano il rispetto del concept. Se le domande e le soglie si scelgono dopo aver visto le partite, si trova sempre una lettura favorevole.

**Decisione.** Livelli riservati, domande e soglie si scrivono prima, in `08_protocollo_prove.md`. I semi dei livelli riservati sono rifiutati dagli strumenti finché la prova non è aperta.

**Conseguenze.** Un livello visto durante la messa a punto non vale più come prova. Una prova fallita si ripete su livelli nuovi, non sugli stessi.

---

## ADR-021: il registro degli eventi è l'unica fonte

**Stato:** Accettata il 2026-12-27.

**Contesto.** I contratti 2.1 prevedevano un registro e una decina di tabelle da tenere allineate. Dopo un'interruzione a metà, registro e tabelle potevano raccontare storie diverse.

**Decisione.** Il kernel scrive solo eventi, a gruppi indivisibili. Lo stato in memoria si ricava rileggendoli; compiti, tentativi e decisioni sono viste SQL.

**Alternative.** Tabelle aggiornate insieme al registro: interrogazioni più rapide, ma due verità da mantenere uguali. Solo file di testo: più semplice, senza garanzie se il processo muore durante la scrittura.

**Conseguenze.** Riprendere e ripetere usano lo stesso codice del funzionamento normale. Cambiare il formato di un evento richiede di saper leggere anche quello vecchio. `node:sqlite` è ancora indicato come sperimentale da Node 22: se cambiasse, l'accesso è tutto in `store.ts`.

---

## ADR-022: il Critic guarda la partita, non solo la scena

**Stato:** Accettata il 2026-12-28.

**Contesto.** Osservare il risultato, notare i difetti e correggerli è il centro di DreamForge. Filmando la partita simulata di "Tetti al tramonto" e riguardandola sono emersi tre difetti che nessun controllo segnalava: il giocatore ignorava le monete, il finale arrivava senza una conclusione, una scritta non si leggeva. I primi due si vedono solo nel tempo. Finora il Critic riceveva immagini ferme, del livello alla partenza e senza la grafica del gioco: nessuno dei tre gli sarebbe apparso.

**Decisione.**

- Oltre alle viste ferme, il Critic riceve una **striscia della partita**: fotogrammi e audio del giro completo, con la grafica e i suoni veri del gioco. La produce `npm run film`.
- I fotogrammi non sono a intervalli fissi ma negli istanti che contano: partenza, ogni salto, ogni moneta, cadute, arrivo, e due dopo l'arrivo. Ognuno riporta secondo ed evento, e ogni rilievo cita il secondo in cui si vede il difetto.
- **Un difetto osservato diventa una prova.** Quando si può misurare, dopo la correzione resta un controllo automatico. È ciò che è stato fatto con questi tre.

**Perché non dare al modello il video e basta.** Gemma 4 12B, già scelto come `local_main`, accetta video e audio e li legge con `llama.cpp` [F25]. Ma del video guarda un fotogramma al secondo, per 60 secondi al massimo, e ascolta fino a 30 secondi [F25]. Un salto dura circa 0,75 secondi: ne vedrebbe al massimo un istante a caso, e di un salto su quattro niente. La striscia usa lo stesso modello e gli stessi ingressi, ma gli istanti li scegliamo noi.

**Costo stimato.** Una partita di 31 secondi dà 32 fotogrammi da 960 x 528, cioè 220 quadretti l'uno: circa 7.000 token, più 900 per l'audio. Sta nel contesto da 16k. *Valori da misurare in M2*, insieme alla memoria.

**Conseguenze.** In M2 si confrontano quattro ingressi sugli stessi difetti: viste ferme, video intero, striscia muta, striscia con audio. Se la striscia non migliora l'accordo con le etichette umane, si toglie. Un audio più lungo di 30 secondi va diviso.

---

## ADR-023: si salvano le ricette, si impara dalle sorprese

**Stato:** Accettata il 2026-12-28.

**Contesto.** L'idea è del responsabile del progetto: conservare tutto ciò che serve a imparare le interazioni fisiche e, in generale, ciò che un modello linguistico non sa già. Ci sono due domande: che cosa salvare, e come sapere che cosa il modello non sa.

**Che cosa salvare.** La simulazione è ripetibile al bit, quindi basta la ricetta: livello, comandi, versione delle regole, semi. Tutto il resto si rigenera. Misure sulla partita di 31 secondi:

| Che cosa | Spazio | Si rigenera? |
|---|---:|---|
| Ricetta compressa | 3 kB | è l'originale |
| Traccia di ogni istante: posizioni, velocità, contatti, eventi | 405 kB, 67 kB compressa | sì, in un quarto di secondo |
| Filmato 960 x 528 con audio | 8,4 MB | sì |

**Che cosa il modello non sa.** Non si può elencare prima, ma si può misurare: **prima di simulare gli si chiede una previsione**. Se la previsione è giusta, quella conoscenza c'è già. Se è sbagliata, è un'esperienza da tenere.

**Decisione.**

1. Ogni prova registra previsione, risultato misurato e differenza. La previsione è un numero o un evento, mai un giudizio.
2. Si tengono solo le **sorprese**, cioè gli errori oltre la soglia di rumore.
3. Da ogni sorpresa il motore ricava i **controfattuali**: cambia una sola grandezza alla volta e rimisura. Esempio vero, 300 prove per casella, 6.600 prove in 5 secondi:

| Vuoto da saltare | 3,5 m | 4,0 m | 4,5 m | 5,0 m |
|---|---:|---:|---:|---:|
| In piano | 100% | 86% | 61% | 22% |
| Con un metro in salita | 82% | 47% | impossibile | impossibile |

4. I numeri diventano tabelle da consultare, le strategie diventano lezioni e skill (M4). L'addestramento resta in M5, con queste sorprese come materiale.

**L'ispirazione: i modelli del mondo.** Il responsabile del progetto si ispira ai modelli del mondo di Demis Hassabis: uno genera ambienti, un agente ci agisce dentro, e il ciclo si ripete [F27]. DreamForge ha la stessa forma, con una differenza: il mondo non lo immagina una rete, lo calcola un motore. È molto più piccolo e meno vario, ma le sue regole non cambiano a metà partita, e ogni risposta è vera per costruzione.

Le due cose si possono unire: una rete **immagina**, il motore **verifica**. Prova eseguita il 2026-12-28 (`tools/spikes/jump_world_model.ts`): una rete minuscola guarda 1.500 salti simulati e impara a prevedere quanti riescono.

| Salti dell'esame, 300 per tipo | Errore medio | Tirando sempre la media |
|---|---:|---:|
| Nuovi, ma dello stesso tipo | 2,6 punti | 21,6 punti |
| Di un tipo mai visto: più larghi, o molto in discesa | 21,2 punti | 44,0 punti |

La previsione costa 6 microsecondi invece di 29 millisecondi: circa 5.000 volte meno. Fuori da ciò che ha visto però si illude: in 4 casi su 300 dà per buono un salto impossibile. Perciò può solo **ordinare le idee da provare**, mai accettarle. E dove sbaglia indica quali esperienze mancano: è lo stesso principio delle sorprese.

**Perché può funzionare.** Un modello da 30 miliardi di parametri, addestrato solo su 14.597 scene simulate con risposte lette dal simulatore, è passato dal 40,7% al 47,6% in una prova di ragionamento fisico su materiale reale, senza etichette umane [F26]. È un guadagno vero ma parziale, su un modello più grande del nostro.

**Limiti.**

- Si impara la fisica **di questo gioco**: la gravità è 24 m/s², non 9,8. Ogni esperienza porta con sé la versione delle regole, e non va spacciata per conoscenza del mondo reale.
- Gli errori del giocatore simulato sono una stima di quelli umani. Servono le partite di persone.
- Il simulatore non sa se un livello è divertente. Quello lo insegnano solo le persone.
- Le esperienze nate da `validation` e `holdout` restano fuori dal materiale di studio.

**Alternative.** Salvare tutti i filmati: migliaia di volte più spazio per la stessa informazione, e un video non contiene velocità e contatti. Addestrare subito sui video: costoso su 12 GB, e insegna ciò che si vede, non perché succede.

---

## ADR-024: il gusto è una previsione da verificare con le persone

**Stato:** Accettata il 2026-12-28.

**Contesto.** L'idea è del responsabile del progetto: un modello non prova emozioni, ma è stato addestrato su ciò che le persone hanno scritto, quindi può valutare se una situazione è divertente, o imparare a farlo. Come il design grafico si studia a scuola e il marketing misura i gusti, anche questa valutazione può diventare una disciplina. Finora il progetto diceva soltanto che il divertimento lo decidono le persone: vero, ma lasciava tutto alla fine.

**Che cosa dicono le prove.** Non vanno tutte nella stessa direzione.

| A favore | Contro |
|---|---|
| GPT-4 ha previsto 469 effetti di 70 esperimenti sociali quanto un gruppo di esperti umani [F29] | Sovrastima sistematicamente quanto sono grandi gli effetti [F29] |
| Consumatori simulati hanno ordinato i prodotti in modo simile a 9.300 risposte vere, circa al 90% del massimo ottenibile [F30] | Dipende da come si pongono le domande: in una variante si scende al 50% [F30] |
| Con esempi giudicati dello stesso gioco, due modelli visivi da 8 miliardi di parametri arrivano al 71-75% nel riconoscere i momenti coinvolgenti [F28] | Senza esempi fanno il 57%, **peggio di chi risponde sempre allo stesso modo** (67%). Scambiano la confusione visiva per coinvolgimento, e quando sono molto sicuri sbagliano di più [F28] |

La lettura è una sola: un modello **non sa** giudicare il divertimento di un gioco nuovo, ma **può imparare** se gli si danno esempi di quel gioco giudicati da persone.

**Decisione.**

1. **Tre voci, mai mescolate.** Il motore misura gli *ingredienti*: tensione, respiri, premi, novità, secondo per secondo. Il modello *prevede* che cosa risponderebbero le persone. Le persone *decidono*.
2. **Si chiede una previsione, non un parere.** Non «è divertente?», ma «su dieci persone, quante direbbero 4 o 5, e in quale secondo si annoierebbero?». La previsione si scrive prima che qualcuno giochi, e non si tocca più.
3. **Si giudica per dimensioni.** Si parte da quelle di un questionario già convalidato per i videogiochi, il miniPXI [F31]: chiarezza degli obiettivi, controllo, sfida, riscontro sui progressi, piacere visivo e sonoro, padronanza, curiosità, immersione, autonomia, significato, divertimento.
4. **Il modello guadagna voce.** In ogni dimensione il suo giudizio è consultivo, finché su persone e livelli mai visti non batte chi risponde sempre allo stesso modo. Dove non ci riesce, resta consultivo. *(Come si misura «battere» è cambiato con l'ADR-032: conta l'ordine dei livelli, su almeno 12.)*
5. **Ogni risposta di una persona diventa un esempio** da mostrare al modello la volta dopo. Le sorprese valgono più delle conferme, come nell'ADR-023.

**Vale anche per il resto della sfera umana.** Lo schema è lo stesso; cambiano gli ingredienti e chi insegna la materia:

| Ambito | Ingredienti misurabili | Previsione da verificare |
|---|---|---|
| Divertimento | tensione, premi, novità, respiri | voto e punto in cui ci si annoia |
| Aspetto | contrasto, gerarchia, numero di colori | che cosa si nota per primo |
| Suono | volume, tempi, somiglianza tra effetti | quale evento si riconosce a occhi chiusi |
| Chiarezza | visibilità della meta, cadute nello stesso punto | dove ci si perde |
| Richiamo, come nel marketing | nessuno | quale di due immagini fa venire voglia di giocare |

**Limiti.**

- I modelli prevedono medie, non persone: gemelli digitali costruiti da centinaia di risposte somigliano poco al singolo [F32]. Il gusto di una persona si impara solo da lei.
- Poche partite non bastano per una scienza. I primi numeri servono a provare il metodo.
- Si punta a far divertire, non a trattenere. **Il tempo passato a giocare e il ritorno compulsivo non sono obiettivi**, neanche se fossero facili da misurare.

**Alternative.** Lasciare tutto alle persone: corretto ma lento, e gli agenti lavorano di notte senza un'indicazione. Fidarsi del modello: le prove dicono di no.

**Primo passo.** Un pilota con una persona: previsioni sigillate in `playtests/pilot_001.json` del gioco, ingredienti misurati con `tools/spikes/experience_curve.ts`. I risultati delle misure stanno nel file sigillato, per non influenzare chi gioca. Nel protocollo `08` entrano la previsione sigillata del Critic, prima dell'apertura, e la dimensione a cui risponde ogni domanda.

**Esito del pilota, 2026-12-30.** Una persona sola, il responsabile: vale come prova del metodo, non come misura.

| | Previsto | Risposto |
|---|---|---|
| Voti a Prima, A metà, Ultima | 1,8 - 2,9 - 3,6 | 1 - 2 - 4 |
| Classifica | Ultima, A metà, Prima | uguale |
| Dove si rompe | seconda metà dell'ultima, perché ripetitiva e senza premi | fine dell'ultima, perché i salti sono troppo lunghi |
| Dove annoia | non previsto | dove non ci sono ostacoli |

L'errore medio sui voti è 0,7 punti, contro 1,33 di chi risponde sempre 3. Il punto era giusto, **il motivo no**: correggendo secondo la previsione si sarebbe spostata una moneta, e i salti sarebbero rimasti lunghi. Le previsioni inoltre stavano tutte più vicine al centro delle risposte vere.

Le due risposte hanno mostrato tre difetti del voto automatico:

1. **Non vede i picchi.** Il concept chiede al massimo il 45% di fallimenti alla fine; due salti superano il 55%, ma il voto fa la media e li perdona.
2. **Non vede i vuoti.** Nell'ultima versione passano 14,1 secondi senza spuntoni né piattaforme mobili, e nessun aspetto lo dice.
3. **Misura le piattaforme mobili in un solo istante di arrivo**, mentre la difficoltà può andare da 0 a oltre il 70% a seconda del momento.

Da qui due varianti, una modifica alla volta (`playtests/pilot_002_variants.ts` del gioco). Fallimenti misurati su otto momenti di arrivo:

| Variante | Voto automatico | Fallimenti: media | massimo | Tratto più lungo senza ostacoli |
|---|---:|---:|---:|---:|
| Ultima, com'è | 89 | 25% | 68% | 14,1 s |
| Salti finali più corti | 91 | 21% | 42% | 14,1 s |
| Anche più ostacoli | 89 | 21% | 42% | 5,2 s |

Le ultime due hanno la stessa difficoltà e cambiano solo per gli ostacoli: giocandole senza sapere quale è quale si capisce se la noia dipendeva davvero da quello. Il voto automatico preferisce la seconda. Finché non rispondono altre persone il voto non si tocca: una sola risposta indica dove guardare, non quanto pesa.

**Secondo pilota, alla cieca, 2026-12-30.** Stessa persona, tre livelli in ordine nascosto e senza voti.

| | Salti più corti | Ultima, com'è | Più ostacoli |
|---|---:|---:|---:|
| Voto previsto | 3,8 | 3,5 | 4,5 |
| Voto dato | 4 | 4 | **5** |
| Voto automatico | 91 | 89 | 89 |
| Cadute previste dal simulatore | 4,6 | 6,7 | 4,5 |
| Cadute vere | 3 | 5 | 2 |

- **Il preferito era previsto**, ma l'errore medio sui voti è 0,4 punti, contro 0,33 di chi risponde sempre 4. Su questa misura la previsione **non batte la risposta banale** e resta consultiva.
- **Il motivo non era previsto:** è piaciuta la combinazione di moneta e ostacolo, nata per caso ([lezione 001](../examples/tetti-al-tramonto/lessons/001_combinare_non_aggiungere.md)).
- **Il voto automatico preferiva quello sbagliato.**
- **Le cadute sono nel posto sbagliato:** sette su dieci dal tetto 3, quasi nessuna sui salti che il simulatore riteneva più duri ([lezione 002](../examples/tetti-al-tramonto/lessons/002_giocatore_simulato_senza_occhi.md)).

---

## ADR-025: il sogno propone, il risveglio verifica

**Stato:** Accettata il 2026-12-28.

**Contesto.** Il responsabile del progetto ha chiarito che il sogno in DreamForge è un'analogia voluta e sostanziale: di giorno si crea, di notte si sogna ciò che si è creato, se ne analizzano i difetti, si valutano soluzioni e si impara per il giorno dopo. La specifica descriveva la notte quasi solo come un controllo di qualità: diagnosi, lezione, prova. Mancava proprio la parte del sogno: rivivere e immaginare.

**Che cosa dicono le fonti.**

- Un agente può imparare **dentro il proprio sogno**, cioè in un mondo generato dalla sua rete, e poi usare ciò che ha imparato in quello vero [F33].
- Se il sogno è troppo facile, impara a barare. In quell'esperimento, 2.086 punti nel sogno sono diventati 193 nel gioco vero, meno di chi muove a caso (210). Con un sogno più incerto i punti sognati scendono a 918 e quelli veri salgono a 1.092 [F33].
- Un'ipotesi delle neuroscienze sostiene che i sogni siano strani **perché** servono a generalizzare, cioè a non imparare a memoria la giornata [F34]. È un'ipotesi, non un fatto accertato.
- Nei ratti il cervello non ripassa tutto allo stesso modo: conta quanto un'esperienza è stata nuova e quanto è durata, e ciò che è già familiare si ripassa meno [F35].

**La prova nel nostro gioco.** Stessa piccola rete dell'ADR-023, sempre 1.500 salti di studio. In un caso sono tutti normali; nell'altro 150 sono sogni strani, esagerati in ogni direzione, **esclusa la zona dell'esame**. Quattro ripetizioni con semi diversi, stesso esame da 300 salti per tipo:

| Errore medio | Solo salti normali | Con un decimo di sogni strani |
|---|---:|---:|
| Salti dello stesso tipo | 2,1 punti | 2,1 punti |
| Salti di un tipo mai visto | 19,4 punti (da 17,6 a 20,5) | 11,0 punti (da 7,0 a 17,0) |

Sognare cose strane migliora in tutte e quattro le ripetizioni ciò che non si è mai visto, senza peggiorare il resto. Il guadagno però varia molto, e la prova riguarda una rete minuscola e un solo tipo di problema: dice che l'idea merita, non che funzionerà uguale con le lezioni degli agenti.

**Decisione.**

1. **Tre modi di sognare:** rivivere, variare, immaginare (specifica, §7.1).
2. **Prima le sorprese.** Si rivive ciò che di giorno è andato diversamente dal previsto, non tutto.
3. **Una quota di sogni strani**, un decimo come *valore iniziale*: situazioni che nessuno ha chiesto, da livelli estremi a concept improbabili. Quelli fisici li risolve il motore, quindi la risposta è vera anche se la situazione è assurda.
4. **Il sogno propone, il risveglio verifica.** Nulla di sognato entra nella memoria attiva senza passare dal motore e dalle regole di promozione. Vale il doppio se a sognare è una rete, che può illudersi.
5. **La notte si giudica dal giorno dopo:** a parità di tentativi, i livelli nuovi devono venire meglio. È già il traguardo di M4.

**La sfera umana.** Di notte gli agenti possono immaginare come reagirebbero le persone (ADR-024), ma nessun motore può confermarlo. Quelle ipotesi restano in attesa finché qualcuno gioca.

**Limiti.**

- L'analogia guida le scelte, non le dimostra: ogni parte resta solo se le misure dicono che serve.
- Finché non c'è M5 il modello non cambia: impara la memoria attorno a lui, non la rete.
- I sogni non toccano `holdout` e non finiscono nel materiale di studio senza la loro etichetta.

**Alternative.** Imparare durante il giorno: ogni lezione entrerebbe senza prova, e sulla stessa GPU rallenterebbe il lavoro. Rivivere soltanto: più semplice, ma insegna a rifare meglio la giornata passata, non ad affrontarne una nuova.

---

## ADR-026: uno studio completo, con ricerca, design vivo e valutatori

**Stato:** Accettata il 2026-12-30.

**Contesto.** L'idea è del responsabile del progetto: il collegio di agenti gestisce il progetto a 360 gradi, come una vera squadra di sviluppo. Si parte dal design e dalla sua documentazione, che poi evolvono insieme al resto. Ricerca e sviluppo vanno di pari passo: si studia che cosa è stato fatto, che cosa c'è oggi e che cosa può piacere, **per prendere spunto e non per copiare**. Servono quindi agenti ricercatori e valutatori di ogni aspetto. Oggi la squadra ha cinque ruoli, nessuno cerca niente, e il concept nasce da una frase e non cambia più.

**Che cosa dicono le prove.**

- Un sistema del 2026 fa quasi questo: otto agenti, **ognuno padrone di un solo tipo di documento**, partono da un documento di design e finiscono con un critico che vede solo le prove, mai il codice. Dieci persone lo hanno preferito al concorrente nel 61% dei confronti decisi [F36]. Sono giochi 2D, 20 compiti, e l'aspetto grafico era migliore nell'altro.
- La ricerca può servire davvero. La previsione del primo pilota aveva sbagliato il motivo; una ricerca di due pagine lo indicava ([ricerca 001](ricerche/001_salti_e_ostacoli.md)).
- **Copiare è il rischio naturale di un modello:** anche i modelli si fissano su soluzioni già viste [F38]. In uno studio sulle idee di prodotto, ispirarsi a un campo diverso ha reso più originali le idee dei modelli migliori solo quando quel campo era **lontano** [F37].
- Più agenti non significa risultati migliori [F1], e abbiamo un solo modello alla volta: i ruoli sono cappelli, non persone in più.

**Decisione.**

1. **Il ciclo comincia prima del livello e non finisce con lui:** ricerca, concept, design, costruzione, prova, valutazione, e di nuovo ricerca sulle domande rimaste aperte.
2. **Ogni documento ha un solo autore**, e gli altri lo leggono:

| Funzione | Ruolo | Di che cosa è autore |
|---|---|---|
| Capire che cosa esiste e che cosa piace | **Ricercatore**, nuovo | schede di ricerca |
| Decidere che gioco è | Director | documento di design e concept |
| Costruire, una disciplina alla volta | Architect | modifiche al livello |
| Giudicare, un aspetto alla volta | Critic | valutazioni, con le prove e una previsione (ADR-024) |
| Attaccare le verifiche | Challenger | casi sbagliati che passano |
| Imparare | Dreamer | lezioni, skill, prompt candidati |
| Tenere la storia | kernel | registro e report |

3. **Il documento di design è vivo.** Ogni cambiamento indica la prova che lo ha causato: una ricerca, una misura o la risposta di chi ha giocato. Se livello e documento non coincidono è un difetto, e si corregge uno dei due. Primo esempio: `examples/tetti-al-tramonto/design.md`.
4. **La ricerca risponde a una domanda**, nata da una decisione da prendere. Formato ripreso da Cymatica: risposta breve, fonti con ciò che è stato letto davvero, che cosa non si è trovato, ipotesi da provare. Non è mai normativa.
5. **Si guarda in tre direzioni:** passato (che cosa è stato provato e perché ha funzionato), presente (che cosa esiste e che cosa ne dice chi gioca), lontano (una fonte da un campo diverso: architettura, danza, musica).
6. **Si prende il principio, non la forma.** Il design nomina i tre giochi più vicini e che cosa ha di diverso da ognuno. Nomi, personaggi, livelli e immagini altrui non entrano. Se la differenza non si riesce a scrivere, l'idea non è pronta.
7. **La ricerca sta fuori dalla missione.** Gli agenti che costruiscono non hanno rete (specifica, §9). Il Ricercatore lavora prima, e ciò che riporta è materiale non fidato: dati, mai istruzioni. È il primo caso d'uso per A2A (ADR-005).

**Come si sa se serve.** Stessi mandati, stesso tempo, con e senza ricerca. Un ruolo che non migliora i risultati si toglie, come per tutti gli altri (ADR-013).

**Limiti.**

- Le recensioni dicono che cosa le persone scrivono, non che cosa provano [F39].
- Un modello locale da 12B potrebbe non bastare per fare buone ricerche: è uno dei motivi per tenere il ruolo fuori.
- Più documenti sono più lavoro. Si comincia con uno: il design di una pagina.

**Quando.** M2 usa ricerche scritte a mano, come la 001, e verifica se cambiano il risultato. Il ruolo entra in M3 se la risposta è sì.

---

## ADR-027: il metodo di apprendimento si sceglie con una gara

**Stato:** Accettata il 2026-12-30. Sostituisce l'ordine fisso dell'ADR-014; suite riservata e regole di promozione restano.

**Contesto.** Il responsabile del progetto dubita che gli adattatori LoRA siano il metodo migliore. L'ADR-014 li mette in fondo a una scala: lezioni, skill, controlli, prompt, LoRA. Le prove uscite da allora dicono che il dubbio è giusto, e che **anche la scala è sbagliata**: l'ordine dipende da che cosa si deve imparare.

**Che cosa dicono le prove.**

- **LoRA vince prima del previsto, ma su compiti ristretti.** Con modelli da 0,6 a 4 miliardi di parametri e 17 compiti, bastano in media circa 50 esempi etichettati perché superi gli esempi messi nel prompt; sul modello da 4 miliardi il vantaggio è netto solo a 100. L'evoluzione dei prompt resta quasi sempre dietro [F40]. È il contrario di quanto suggeriva [F12]: altri modelli, altri compiti. Quattordici compiti su 17 sono sintetici.
- **Sommare i metodi può far male.** Nello stesso studio, evolvere il prompt sopra un LoRA ha fatto perdere da 7,5 a 21 punti.
- **La memoria aiuta i modelli forti più dei deboli.** Cinque metodi che accumulano esperienza hanno migliorato 13 o 14 configurazioni su 15 con due modelli capaci, e solo 4 su 15 con il più debole: se si sbaglia quasi sempre, la memoria si riempie di errori [F41]. Il nostro modello locale è più piccolo di tutti e tre.
- **Imparare una cosa ne disturba un'altra.** Se prompt e memoria sono comuni a tutti i compiti, le regole di uno interferiscono con gli altri [F42].
- **La nostra prova:** una rete minuscola, addestrata da zero in una decina di secondi, prevede la riuscita di un salto con 2-3 punti di errore (ADR-023). Per quella conoscenza un modello linguistico non serve.

**Decisione.**

1. **Prima si chiede che tipo di conoscenza è**, poi si scelgono i metodi da provare:

| Che cosa si impara | Si comincia da | Rivale |
|---|---|---|
| Fatti e misure | tabella da consultare | nessuno: non si addestra ciò che si può leggere |
| Intuizione fisica | rete piccola da zero, verificata dal motore | tabella interpolata |
| Strategie di progetto | lezioni e skill, separate per disciplina | prompt |
| Giudizi ristretti: gusto, difetti visibili | esempi nel prompt | LoRA su un modello piccolo, da circa 50 esempi in su |
| Idee nuove | molti tentativi diversi, tenendo i migliori di ogni genere | un solo filone migliorato |
| Modo di lavorare in generale | prompt | LoRA sul modello principale, in M5 |

2. **Si sceglie con una gara:** stessi esempi, stesso tempo, giudizio sulla suite riservata. A parità, entro il rumore, vince il più semplice da togliere.
3. **Si memorizzano solo successi verificati dal motore**, e ogni lezione vale per una disciplina finché non dimostra di valere altrove.
4. **LoRA non è l'ultimo gradino: è un concorrente.** Per i giudizi ristretti può entrare già in M4. Per il modello principale restano le condizioni di M5.

**Da tenere d'occhio.** Una rete che legge un documento e produce subito l'adattatore, senza addestramento ogni volta [F44]: somiglia molto all'idea di "imparare durante la notte". Va però preparata per ogni modello di base, e non è per 12 GB.

**Limiti.** Due modelli non stanno insieme in memoria: un modello piccolo specializzato lavora a blocchi, quando l'altro è scarico. La riga sulle idee nuove è un'ipotesi nostra, nata dai blocchi su massimi locali già osservati (specifica, §4.8). E cinquanta giudizi di persone, per il gusto, sono tanti: oggi ne abbiamo tre.

---

## ADR-028: la documentazione è la memoria, e passa da un gioco al successivo

**Stato:** Accettata il 2026-12-30.

**Contesto.** Due idee del responsabile del progetto. La prima: la memoria degli agenti può appoggiarsi alla documentazione, purché si consulti in modo intelligente, per esempio con un server MCP che la indicizza per tag e concetti. La seconda: finito un gioco si passa al successivo **usando ciò che si è imparato**, restando nei videogiochi per semplicità e riusando parti di Cymatica e Aura.

Il problema è concreto: i tre progetti hanno insieme 4.319 sezioni e 761.000 parole. Il contesto del modello locale ne contiene circa un settantesimo (stima).

**Che cosa dicono le prove.**

- Su un documento di 780 pagine, cercare per parole ha risposto bene al 51% delle domande; la ricerca per somiglianza al 16%. Un agente che cerca, guarda l'indice e legge, attraverso un server MCP di sola lettura, è arrivato al 59%: differenza dal 51% non significativa [F45].
- Nel passare da un tipo di progetto a un altro aiuta di più ciò che è scritto in astratto. Da un 52,3% di partenza, le azioni grezze portano al 53,4%, le lezioni al 56,0% [F46]. Un secondo studio trova lo stesso: le azioni grezze peggiorano, le lezioni astratte aiutano [F47].
- **La memoria di un altro progetto può fare danni:** esempi simili solo in apparenza, controlli deboli presi per buoni, buone pratiche fuori posto [F46]. I danni si concentrano sui compiti difficili [F47].

**La prova.** `knowledge/` divide i documenti dei tre progetti in sezioni e le cerca per parole e per 28 concetti. I concetti fanno incontrare chi scrive «vicolo cieco» e chi scrive «vie d'uscita». Ventiquattro domande scritte prima del motore; metà per metterlo a punto, metà guardate una volta sola:

| Risposta giusta tra le prime sei | Solo parole | Con i concetti |
|---|---:|---:|
| Domande usate per la messa a punto | 7 su 12 | 9 su 12 |
| Domande riservate | 5 su 12 | **8 su 12** |

Tutto l'indice si ricostruisce in circa un secondo, senza modelli e senza GPU.

**Decisione.**

1. **I documenti sono la memoria.** Non se ne tiene una seconda copia: l'indice si può buttare e rifare.
2. **Una biblioteca, due porte.** Chi sviluppa la usa via MCP (`search_docs`, `read_section`, `outline_docs`, `list_concepts`), da subito. Gli agenti interni chiamano la stessa libreria attraverso il kernel, senza MCP (ADR-004).
3. **Conta che cosa si sta leggendo.** Una decisione accettata viene prima di un appunto, ciò che è sostituito va in fondo, e lo stato è sempre visibile.
4. **Tre scaffali: gioco, studio, generale.** Una lezione nasce nel suo gioco. A fine progetto un'ultima notte rilegge tutto e propone quali far salire. Sale allo studio solo se è scritta in astratto e dice **per che cosa vale, con quale prova e che cosa la smentirebbe**. Diventa generale solo dopo aver aiutato un secondo gioco.
5. **Le lezioni hanno un formato breve** e stanno nel repository del loro gioco, in `lessons/`. Quelle promosse passano a DreamForge. Le prime due vengono dal pilota di "Tetti al tramonto".
6. **Si riusano programmi e metodi interi** degli altri progetti, non pezzi copiati ([ricerca 002](ricerche/002_che_cosa_riusare.md)).

**Come si sa se funziona.** Il secondo gioco si progetta due volte, con e senza lo scaffale dello studio, a parità di tempo. Se la memoria non aiuta, o fa danni, si vede lì.

**Limiti.**

- Domande, risposte attese, concetti e motore hanno lo stesso autore, che conosceva anche le domande riservate mentre scriveva i concetti. Il vantaggio vero è probabilmente più piccolo.
- Una domanda su tre non trova la risposta al primo colpo. Un agente può riprovare con altre parole; quanto ci riesca un modello da 12B è da misurare.
- La ricerca per somiglianza non è stata provata sui nostri testi: è un concorrente da far gareggiare (ADR-027).

**Alternative.** Un archivio separato di ricordi: due verità che si allontanano. Tutto nel prompt: non ci sta. Un servizio esterno: contro il lavoro in locale.

---

## ADR-029: gli agenti giocano, con tre giocatori e una persona

**Stato:** Accettata il 2026-12-30.

**Contesto.** Il responsabile del progetto vuole che gli agenti imparino a fare da soli le valutazioni che oggi fa lui, **giocando**: con il computer use, o con uno strumento come Cua Driver. Il secondo pilota ha mostrato perché serve: il giocatore simulato conosce ogni misura ma non vede lo schermo, e ha sbagliato il punto in cui si cade.

**Che cosa dicono le prove.**

- Tre agenti che giocano guardando lo schermo superano tra il 55% e il 66% dei livelli nei giochi di piattaforme, contro l'87% delle persone. La causa indicata è il tempo: sbagliano il momento, anche perché impiegano troppo a decidere [F48].
- Un agente può impiegare più di dieci secondi per una singola azione [F49]. Un nostro salto dura 0,75 secondi.
- Cua Driver comanda programmi su Windows, macOS e Linux in secondo piano e parla MCP [F50]. Risolve il **come premere**, non il tempo.

**Decisione.** Non un giocatore, ma tre, ognuno per ciò che sa fare:

| Giocatore | Che cosa vede | Quanto gioca | A che cosa risponde |
|---|---|---|---|
| **Mano veloce**: quello simulato | le misure del motore | migliaia di partite | si può finire? dove si cade? |
| **Occhi lenti**: un agente che guarda | solo l'immagine, nel formato di chi gioca | poche partite, **con il gioco fermo mentre pensa** | si capisce dove andare? che cosa mi aspettavo? dove mi annoierei? |
| **Estraneo**: computer use o Cua | il gioco finito, dall'icona in poi | una partita per versione | si installa, parte, si sente, si capisce il menu? |

- **Gli occhi lenti non usano Cua per il nostro gioco.** Il motore è nostro: può avanzare di mezzo secondo e aspettare. Bastano tre comandi, *guarda, muovi, racconta*. Ogni partita resta registrata e ripetibile.
- **Con limiti umani:** l'immagine arriva in ritardo, da 0,35 a 0,70 secondi come nella ricerca di Cymatica, e una mossa iniziata non si corregge subito. Un giocatore perfetto non insegna niente.
- **Cua serve al Ricercatore**, per provare giochi di altri che il responsabile possiede, e all'Estraneo. Lavora in un ambiente separato, mai sul desktop con i dati personali.

**Come imparano a valutare da soli.** Prima di ogni prova gli agenti scrivono voti, motivi e cadute previste. Le persone rispondono. Ogni differenza diventa un esempio o una lezione. In ogni dimensione un giudizio passa da consultivo a decisivo quando, su persone e livelli mai visti, batte la risposta banale; da lì le persone servono solo a campione. A oggi:

| Giudizio | Pilota 1 | Pilota 2 | Voce |
|---|---|---|---|
| Quale versione piace di più | giusto | giusto | consultiva, promettente |
| Quanto piace | meglio del banale | peggio del banale | consultiva |
| Perché | sbagliato | sbagliato | consultiva |
| Dove si cade | non chiesto | sbagliato | da ritarare |

**Prima cosa da fare.** Ritarare la mano veloce sulle cadute vere. La causa principale è già nota: un salto da spigolo a spigolo di 3,57 m perdona 8 gradi di mira, uno diritto 20, e il giocatore simulato ne sbaglia al massimo 7 ([lezione 003](../examples/tetti-al-tramonto/lessons/003_spigolo_contro_spigolo.md)). L'ha indicata chi giocava, in una frase; il motore l'ha confermata in pochi secondi. **È il modo di lavorare da insegnare agli agenti: una persona dice dove, il motore dice quanto.** Le dieci cadute note non bastano per ritararlo: nessun errore di mira fisso spiega insieme le tante cadute dal tetto 3 e le pochissime sugli ultimi salti di spigolo, più stretti. Per questo la pagina misura ora di quanti gradi si sbaglia a ogni salto, e se si finisce nel vuoto o sugli spuntoni. La prima partita misurata ha corretto due conclusioni affrettate: quel giorno il simulatore aveva previsto bene il numero di cadute, e la modifica al tetto 3 non può prendersi il merito (lezioni 002 e 003). **Quattro partite di una persona non bastano per una lezione: servono a sapere che cosa chiedere alla prossima.** Poi guardare ogni svolta su schermo verticale.

**Limiti.**

- Giocare non è provare gusto. Un agente può dire che cosa si vede e che cosa si aspettava; se diverta resta una previsione.
- Un modello locale da 12B vede peggio di quelli degli studi citati. Se non regge, gli occhi lenti saranno un agente esterno (ADR-005).
- Con il gioco fermo, l'agente non può dire se un passaggio è troppo veloce: quello lo misura la mano.

**Alternative.** Un solo giocatore con il computer use: troppo lento per i salti. Addestrare una rete a giocare: possibile, ma impara a vincere, non a dire che cosa non si capisce.

---

## ADR-030: DreamForge è il generatore, i giochi sono prodotti

**Stato:** Accettata il 2026-12-30: è una precisazione del responsabile del progetto.

**Contesto.** "Tetti al tramonto" era cresciuto dentro DreamForge: livelli in `examples/`, prove in `benchmarks/`, titolo e testi nel codice della pagina. Così il generatore conosceva un solo prodotto e ogni nuovo gioco l'avrebbe gonfiato.

**Decisione.**

1. **Un gioco è un repository a sé**, con questa forma:

| File o cartella | Contenuto |
|---|---|
| `dreamforge.json` | nome, testi, versione delle regole con cui è stato misurato |
| `concept.json`, `mandate.json`, `design.md` | che gioco è e perché è cambiato |
| `levels/` | versioni, impronte, partite dimostrative |
| `playtests/` | previsioni sigillate e risposte delle persone |
| `lessons/` | ciò che si è imparato in questo gioco |

2. **Qui restano** motore, agenti, contratti, strumenti e lo scaffale dello studio. Più due cartelle in `examples/`: un gioco minuscolo per i test e **il prototipo**.
3. **Il motore non contiene giochi.** La pagina è fatta di tre file: pagina, motore, dati del gioco. Lo stesso motore serve a tutti.
4. **Un gioco dichiara le regole con cui è stato misurato.** Se il motore cambia regole, la costruzione si ferma e chiede di rimisurarlo.
5. **Costruire controlla:** impronte, partite che arrivano in fondo, risultati dichiarati. Un livello ritoccato a mano dopo la misura non passa.

**Perché il prototipo resta qui.** Il responsabile del progetto ha chiesto di valutarlo. A favore: tutte le misure pubblicate parlano di lui, i commit che datano le previsioni sigillate sono in questa storia, pesa meno di 300 kB e chi arriva vede un gioco vero. Contro: si rischia di mescolare di nuovo. Il rischio è coperto dal punto 3, controllato da un test: il motore non lo conosce. Ha la stessa forma dei giochi esterni, quindi portarlo fuori un giorno vuol dire spostare una cartella. **Dal secondo gioco in poi, un repository per ciascuno.**

**Conseguenze.** Il ciclo dream lavora su un gioco e propone modifiche a DreamForge solo quando una lezione sale di scaffale. La biblioteca (ADR-028) legge anche i repository dei giochi.

**Che cosa resta mescolato.** L'aspetto (tetti, lanterna, città al tramonto) e alcune parole della pagina sono ancora nel motore. Si separano con il secondo gioco, quando si vedrà che cosa cambia davvero: farlo adesso vorrebbe dire indovinare.

---

## ADR-031: gli altri progetti offrono servizi, a cominciare dalla musica

**Stato:** Accettata il 2026-12-30.

**Contesto.** Il responsabile del progetto propone che Cymatica esponga un MCP per generare musica. La prova di fattibilità c'è: il suo motore musicale compila su Linux con tre righe corrette e scrive 69 secondi di brano in 0,8 secondi, con la stessa impronta registrata su Windows ([ricerca 002](ricerche/002_che_cosa_riusare.md)). Cymatica prevede già un server MCP, ma per la valutazione, non per dare musica ad altri.

**Decisione.**

1. **Il servizio appartiene a chi lo sa fare.** Il server vive nel repository di Cymatica e lo decide Cymatica, con le sue regole. DreamForge ne è un cliente, e funziona anche senza.
2. **Prima il comando, poi la porta.** Al centro c'è un programma da riga di comando, `seme e richiesta in ingresso, WAV e scheda in uscita`. MCP è un involucro sottile sopra lo stesso programma: serve agli agenti di sviluppo e ad altri progetti; il kernel di DreamForge può chiamare il comando direttamente.
3. **Si chiede un'intenzione, non delle note:** durata, carattere, tensione nel tempo. DreamForge conosce la curva di tensione di ogni livello: è la cosa più utile che può mandare.
4. **Tre strumenti:** `compose` (genera), `describe` (tempo, sezioni e momenti forti, per sincronizzare), `render_stems` (le parti separate, se il gioco le mescola da solo).
5. **Ogni brano è ripetibile:** nel gioco si salvano seme, versione e impronta, e accanto il file audio.

**Che cosa Cymatica sa fare oggi.** Un brano da 60-90 secondi in forma A, B, A', scelto da un seme fra 1.536 profili. Non accetta ancora durata, carattere o tensione: il punto 3 è lavoro nuovo, da progettare lì.

**Stesso schema per Aura:** la voce italiana, se un gioco la chiede.

**MCP o A2A?** Generare un brano è uno strumento: si chiede e si riceve. Se un giorno Cymatica avrà un direttore musicale che ragiona, discute la richiesta e propone alternative, allora sarà un agente e A2A sarà la porta giusta (ADR-005).

**Limiti.** Lo stile di Cymatica nasce per un altro genere: che stia bene altrove lo decide chi ascolta. Un servizio in più è un programma in più da installare e tenere aggiornato.

---

## ADR-032: il metodo si corregge dopo la prova su sé stesso

**Stato:** Accettata il 2026-12-30.

**Contesto.** Il responsabile del progetto ha chiesto di provare il metodo sul metodo stesso. Otto prove, sette con previsione sigillata, in mondi in cui la risposta è nota o su partite vere ([ricerca 003](ricerche/003_il_metodo_alla_prova.md)). Quattro regole non reggono, una che volevo cambiare è giusta.

**Decisione.**

1. **Il giocatore simulato dimostra che si può finire, non quanto è difficile.** Le cadute vere non stanno dove le prevede. Finché non batte «si cade ugualmente dappertutto» su partite che non ha visto, l'aspetto *difficoltà* resta nel voto ma è segnato come non convalidato, e nessuna modifica si giustifica solo con lui. Ritararlo sulle partite salvate viene prima di ogni altro lavoro sul voto.
2. **`P1` confronta le medie.** La soglia diventa l'errore della differenza tra le medie, che si stringe con le prove, con almeno 20 partenze per parte. Un guadagno sotto 0,02 si dichiara «non visibile», non «assente».
3. **Un previsore si giudica dall'ordine**, non dall'errore sui voti: deve ordinare i livelli come le persone, su almeno 12 livelli mai visti, con una soglia che tenga conto di quante dimensioni si provano insieme. Sostituisce il punto 4 dell'ADR-024.
4. **Una lezione si usa dopo una conferma**, su un altro livello o un'altra partita. Prima è un'ipotesi: si può provare, non imporre. Si tiene il conto separato di quante volte si azzecca *che cosa* succede e *perché*: se i «perché» veri superano tre su quattro, si può tornare a usarle subito.
5. **Tra i finalisti sceglie una persona, non il voto.** Il ciclo parte da più punti e porta tre livelli diversi, non tre versioni dello stesso.
6. **Si confronta sempre con gli stessi dadi.** Il ciclo resta com'è: rimisurare ogni vincitore con prove nuove, che sembrava più rigoroso, peggiora i livelli.

**Poi deciso con gli ADR 033 e 035:** `Q3` con tolleranza 0,10 invece di 0,02, solo per il progetto in cui ha vinto la gara.

**Regola generale.** Ogni strumento che dà un giudizio, anche nostro e anche senza AI, prima di essere creduto deve battere la risposta banale. Al giocatore simulato non l'avevamo mai chiesto.

**Limiti.** Una persona sola, cinque partite, un concept, un progettista senza AI. I numeri delle soglie sono valori iniziali.

**Alternative.** Aspettare più dati prima di cambiare: ma `P1`, così com'è scritta, sbaglia di più quanti più dati ha.


---

## ADR-033: il metodo si controlla mentre si usa

**Stato:** Accettata il 2026-12-30.

**Contesto.** Il responsabile del progetto chiede una sorta di autodiagnosi del metodo, per ottimizzarlo mentre si usa. La [ricerca 003](ricerche/003_il_metodo_alla_prova.md) aveva trovato strumenti a cui credevamo senza averli mai messi alla prova, ma era un esame fatto una volta. Fonti e collaudo stanno nella [ricerca 004](ricerche/004_autodiagnosi.md).

**Che cosa dicono le prove.** Chi si migliora da solo non può certificarsi con il proprio voto: in otto sistemi riesaminati nessun valutatore interno era una buona prova del progresso [F55]. Senza casi noti che non può toccare, il metro finisce per promuovere tutto, e **dal risultato finale non si vede** [F54]. Inoltre chi guarda i dati di continuo con le statistiche solite trova qualcosa per forza [F53].

**Decisione.**

1. **Ogni strumento che giudica scommette contro la sua risposta banale.** Parte da 1; il capitale cresce quando ci azzecca e cala quando sbaglia. Le scommesse restano valide anche guardando dopo ogni dato [F51].
2. **Quattro stati, ognuno con una conseguenza scritta:** in prova, convalidato, smentito, peggiorato. Il comando `npm run method` li mostra, insieme a quanti dati mancano e a che cosa conviene fare adesso.
3. **Due asticelle.** Per credere a chi giudica servono 20 a 1. Per una manopola che si può rimettere com'era bastano 5 a 1, con al massimo 15 partenze di pazienza.
4. **Chi è smentito non si riscatta aspettando.** Si corregge, e la versione nuova ricomincia da 1 con un'asticella più alta. Chi è convalidato resta sotto osservazione [F52].
5. **Le regole gareggiano mentre si lavora.** Ogni progetto parte comunque da più punti (ADR-032): alcune partenze usano la sfidante. Così provare una regola non costa lavoro in più.
6. **L'autodiagnosi gira le manopole, non tocca l'esame.** Risposte banali, asticelle, casi noti e suite riservate cambiano solo con una decisione scritta, come questa.

**La prima gara si è già chiusa**, mentre si scriveva questo documento. `Q3` che perdona fino a 0,10 in un aspetto, invece di 0,02, vince dopo 7 partenze: 6 volte su 7, in media 3,8 punti in più, 8,7 a 1. Nelle cinque partenze misurate aspetto per aspetto nessuno ci perde più di un punto in media, e il guadagno viene soprattutto dal ritmo (da 55 a 68), non dalla difficoltà, che è la misura di cui non ci fidiamo. **Con questa decisione la tolleranza è passata a 0,10.** *(Corretto dall'ADR-035: vale per «Tetti al tramonto», dove la gara è stata vinta, non per tutti.)* L'ADR-032 chiedeva una ventina di partenze, ma prima di sapere quante ne servono per una manopola che si può rimettere com'era.

**Che cosa non fa.** Non inventa strumenti né sfidanti nuovi: quello è il lavoro della notte. Non decide che cosa è divertente.

**Limiti.** Le scommesse suppongono che i dati non si ripetano: le partite della stessa persona si somigliano, quindi i verdetti di oggi valgono per lei. Sono anche più prudenti del necessario: riconoscono meno effetti veri di un esame a numero di prove fissato [F53].

**Alternative.** Un esame periodico come quello della ricerca 003: più approfondito, ma tra un esame e l'altro si lavora alla cieca. Restano utili tutti e due. Lasciare che un modello giudichi il metodo: è proprio ciò che le fonti sconsigliano.

---

## ADR-034: fermare e riprendere una sessione di agenti

**Stato:** Accettata il 2026-12-30.

**Contesto.** Il responsabile del progetto chiede come interrompere in modo sicuro una sessione di agenti e come ripristinarla. Il registro a eventi (ADR-021) doveva già bastare, e il README lo prometteva. Provandolo davvero:

| Che cosa succede | Prima | Adesso |
|---|---|---|
| Processo ucciso, o corrente che manca | si riprende | si riprende |
| Ctrl+C con ruoli che rispondono subito | **non succede niente** | pausa in 0,3 secondi |
| Ctrl+C negli altri casi | **chiusura definitiva**, non si riprende più | pausa, lo stesso comando riprende |
| Due avvii sulla stessa cartella | **registro rovinato**: 45 tentativi con 30 nomi, impossibile rileggerlo | il secondo è respinto |
| Ripresa con regole o misure cambiate | voti diversi mescolati, **senza avviso** | ci si ferma; con `--accept-changes` si rimisura e si continua |
| Computer in sospensione | le ore di sonno consumano il budget | non contano |
| Modello che sta scrivendo | si aspettano fino a 6 minuti | si abbandona, avvisandolo; non conta come tentativo |

Il paradosso era che staccare la corrente fosse più sicuro che premere Ctrl+C.

**Decisione.**

1. **Pausa e fine sono due cose diverse.** La pausa è il gesto normale e non costa niente. La fine (`--finish`, regola `K7`) è una scelta esplicita.
2. **Si progetta per lo spegnimento brusco**, e la pausa ordinata è solo un caso più comodo: nessuna garanzia dipende dall'aver ricevuto un segnale. Su Windows, per esempio, un processo può essere chiuso senza preavviso.
3. **Una cartella ha un solo padrone.** Il blocco lo tiene il sistema operativo e sparisce con il processo.
4. **Si riprende solo con le stesse misure**, o dichiarando che sono cambiate.
5. **In pausa tutto sta in un file**, `studio.sqlite`: è anche il modo di spostare un lavoro dal cloud al PC.

**Per gli agenti veri, da M2.** Con un modello locale si aggiungono tre problemi che oggi non esistono:

- **Il server del modello può sopravvivere** al kernel ucciso e tenere occupata la memoria della scheda. Il kernel lo avvia con un blocco come quello della cartella; alla ripresa, se lo trova ancora vivo, lo riusa se è lo stesso modello, altrimenti lo chiude.
- **La stessa domanda può avere una risposta diversa.** Va bene, perché ciò che è già stato risposto è salvato e non si richiede. Modello e prompt entrano in `setup`: se cambiano, la ripresa lo dice.
- **Le azioni che lasciano un segno fuori**, come scrivere un file, fare un commit o chiedere un brano a Cymatica, si salvano **prima come intenzione e poi come esito**. Alla ripresa un'intenzione senza esito si controlla: se è già successa si registra, altrimenti si rifà. Per questo ogni azione di quel tipo deve potersi ripetere senza danni.

Se un giorno più agenti lavorano insieme, ognuno prende un compito in prestito con una scadenza: se muore, il compito torna in coda. Finché c'è un modello solo (ADR-019) non serve.

**Limiti.** Provato con ruoli simulati. Il blocco della cartella non è affidabile su dischi di rete. Un disco che si rovina non si ripara: per i lavori lunghi conviene copiare `studio.sqlite` durante una pausa.

**Alternative.** Uno strumento pronto per flussi durevoli: risolverebbe anche casi che non abbiamo, ma è un servizio in più da installare, contro il lavoro in locale con un solo processo. Salvare lo stato intero ogni tanto: più semplice, ma si perde ciò che è successo in mezzo.

---

## ADR-035: metodo generale, regole proprie di ogni progetto

**Stato:** Accettata il 2026-12-30.

**Contesto.** Due osservazioni del responsabile del progetto: il metodo non deve restare legato a questo gioco, ma adattarsi a qualsiasi cosa; ha senso invece un insieme di regole specifiche per un progetto. Aveva ragione su tutte e due, e l'errore era già stato fatto: la tolleranza di `Q3` era stata cambiata **per tutti** dopo una gara vinta **su un gioco solo**, contro l'ADR-028, che chiede di aver aiutato un secondo progetto. L'autodiagnosi, scritta poche ore prima, parlava di tetti e cadute.

**Decisione.** Tre strati, ognuno con il suo posto:

| Strato | Che cosa contiene | Dove | Chi lo cambia |
|---|---|---|---|
| **Metodo** | come si giudica, si gareggia, si riprende | `method/` | una decisione scritta |
| **Adattatore** | come tradurre un mestiere per il metodo | `adapters/`, o accanto al progetto | chi conosce il mestiere |
| **Progetto** | i suoi strumenti, le sue prove, **le sue regole** | la cartella del progetto | chi ci lavora, con prove |

1. **Il metodo non sa che cosa si costruisce.** Conosce sei forme di prova: dove, ordine, quota, confronto, probabilità, regola. Una prova automatica controlla che non dipenda da nessun altro pezzo e che non nomini nessun mestiere.
2. **Le scale si adattano ai dati.** Un confronto in punti, secondi o euro dà lo stesso verdetto. Una gara chiama un comando qualunque, in qualunque lingua, che scrive un numero.
3. **Ogni progetto ha le sue regole**, in `rules.json`. Sono vincoli (fermano), guide (le leggono i ruoli indicati) o manopole (danno il valore di un parametro). Ognuna dice **da dove viene e che cosa la smentirebbe**.
4. **Un'ipotesi non può essere un vincolo.** Comincia come guida, e chi la legge sa che è un'ipotesi (ADR-032).
5. **Gli insiemi si ereditano:** un progetto può partire da quello del suo genere, correggerlo o spegnere una regola, scrivendo perché. Vince chi è più vicino al progetto.
6. **L'esame non è una manopola:** asticelle, risposte banali e casi noti non si possono cambiare da un `rules.json`.
7. **Se le regole cambiano durante una pausa, la ripresa se ne accorge** e chiede che cosa fare (ADR-034).

**Lezione e regola.** Una lezione spiega e discute; una regola è la sua forma breve, che un agente può seguire e il kernel può controllare. Da una lezione possono nascere zero, una o più regole.

**Prova.** Lo stesso nucleo lavora oggi su due mestieri senza niente in comune: il gioco, e la ricerca nella documentazione dello studio, dove i concetti battono le sole parole 18 a 1. Le sue prove automatiche usano un forno. Le regole di «Tetti al tramonto» segnalano da sole, nella versione «Da sola», proprio i due difetti indicati da chi ha giocato, e nessuno nella versione «Con te»: è una verifica che sono scritte bene, non che siano giuste, perché vengono da quelle stesse partite.

**Che cosa resta legato ai livelli di gioco.** Il **kernel**: compiti, tentativi, registro, pausa e ripresa sono generali nella forma, ma i tipi sono quelli di un livello, i cinque aspetti sono fissi e la modifica è un delta di scena. Non è stato toccato perché un'interfaccia disegnata su un caso solo sarebbe indovinata. Si separa quando arriva il secondo mestiere vero da far costruire agli agenti, non solo da giudicare. I punti da staccare sono sei: impronta, applicazione di una modifica, misura, elenco degli aspetti, fotografie, contratti dei ruoli.

**Limiti.** Le guide oggi le leggono ruoli simulati, che le ignorano: si vedrà in M2 quanto un modello le segue. Una regola in più è anche contesto in più da leggere: se crescono, vanno sfoltite.

**Alternative.** Un metodo diverso per ogni progetto: si ricomincerebbe ogni volta da capo, e i verdetti non si potrebbero confrontare. Regole soltanto a parole, nella documentazione: più libere, ma nessuno si accorge quando non vengono rispettate.

---

## ADR-036: uno standard per far nascere le regole

**Stato:** Accettata il 2026-12-30.

**Contesto.** L'ADR-035 dà a ogni progetto le sue regole, ma non dice come si scrivono. Il responsabile del progetto propone di includerlo nel metodo, con una distinzione che teniamo: forse non esiste un procedimento che vada bene per tutto, ma linee guida e uno standard da rispettare sì.

**Che cosa dicono le prove.**

- **Poche.** Oltre 5-6 vincoli insieme anche i modelli migliori non li rispettano più tutti; per la maggior parte la soglia è tra 2 e 4 [F57]. I modelli piccoli, come quello che useremo in locale, peggiorano prima [F56].
- **Necessarie.** Gli agenti le istruzioni le seguono, e proprio per questo quelle inutili fanno danni: i file scritti da un modello non migliorano i risultati e costano il 20% in più [F58].
- **Ben fatte.** L'ingegneria dei requisiti ha già i criteri: una cosa sola, un solo significato, verificabile, necessaria [F59].

**Decisione.** Lo standard è in [`10_regole_di_progetto.md`](10_regole_di_progetto.md):

1. **Sette domande prima della prima regola.** Valgono per qualsiasi progetto; le risposte no.
2. **La provenienza decide il peso.** Ciò che ha deciso chi ha voluto il progetto vale subito; ciò che ha detto una persona è un'ipotesi; un parametro nasce da una gara.
3. **Un limite deve distinguere:** ha un esempio che lo viola e uno che lo rispetta, e il controllo li misura davvero.
4. **Al massimo cinque per ruolo**, le più importanti per prime. Quelle che può controllare una macchina possono non essere dette a nessuno.
5. **Le regole ritirate restano scritte**, con il motivo.
6. **Una macchina controlla la forma** (`npm run rules`), le prove controllano se è vera.

**La prima applicazione è stata su di me.** Le cinque regole scritte un'ora prima per «Tetti al tramonto» non erano in regola, nessuna: mancava la provenienza, una diceva tre cose insieme, una usava una parola vaga, e il limite sui tratti vuoti distingueva a malapena il livello noioso da quello piaciuto (8 secondi, contro 8,1 e 3,2). Ora sono sei e lo rispettano. Lo rispetta anche la ricerca nella documentazione, che non è un gioco. Lì gli esempi misurati hanno trovato un errore nella regola: chiedeva un numero fisso di risposte, che su un computer senza gli altri progetti non si raggiungeva. Ora si confronta con la risposta banale.

**Limiti.** Il controllo delle parole vaghe e quello delle frasi doppie sono approssimativi: possono sbagliare in tutti e due i sensi. Il numero cinque viene da prove su istruzioni molto semplici, con modelli diversi dal nostro: in M2 si misura con il nostro. Le sette domande sono nate da due progetti dello stesso autore.

**Alternative.** Far scrivere le regole a un modello a partire dal repository: è ciò che le prove sconsigliano, se poi non si verificano. Nessun limite di numero, con una ricerca che porta solo quelle pertinenti: utile più avanti, ma nasconde il problema di averne troppe.

---

## ADR-037: gare su macchine a noleggio, gratis quando si può

**Stato:** Accettata il 2026-12-31.

**Contesto.** Il responsabile del progetto chiede se conviene usare una macchina a pagamento di Google Cloud. Una gara lunga occupa un computer per ore, ma si divide benissimo: ogni partenza è indipendente. I computer standard di GitHub sono gratuiti per i repository pubblici, con 4 processori e fino a 20 lavori insieme. Bastano, e non chiedono né chiavi né un conto.

**Un difetto trovato prima di partire.** Le partenze contavano nell'ordine in cui finivano. Con due alla volta l'effetto è trascurabile, con quindici insieme no. Se due modi di lavorare sono identici, ma chi fa meglio finisce anche prima, la sfidante «vince» per errore dal 31 al 56% delle volte, invece del 15% (`tools/spikes/method/race_order.ts`).

**Decisione.**

1. **Contano i semi, in fila.** Il verdetto non dipende da chi finisce prima, e il conto si ferma al primo buco. Una partenza fallita si rifà: non può sparire proprio quella scomoda.
2. **Tre passi separati:** un piano (`--plan`), una partenza per macchina (`--only`), una raccolta (`--collect`). Non sanno niente di GitHub: vanno bene per qualunque insieme di computer.
3. **I due modi di lavorare di una partenza girano sulla stessa macchina.** Una macchina diversa può spostare i numeri, non il confronto.
4. **La raccolta è tutto o niente.** Se una partenza già nota torna con un numero diverso si ferma: o è cambiato il progetto, o la macchina fa conti diversi.
5. **GitHub legge soltanto.** Il lavoro automatico non può scrivere nel repository. I risultati entrano nel registro con un commit, che qualcuno guarda.
6. **Nessun servizio esterno diventa obbligatorio.** Questa è una comodità: `npm run race` fa la stessa gara su un computer solo.

**Prove.** Previsioni sigillate in [`predictions_gare_su_github.md`](../benchmarks/method/predictions_gare_su_github.md).

| | Previsione | Risultato |
|---|---|---|
| G1, G2 | stessi numeri di qui | sì: 7 partenze su 7 identiche, alla cifra |
| G3 | controllo in meno di 30 minuti | 15 minuti |
| G4 | perdonare 0,20 o 0,10 è troppo simile | **sbagliata**: vince 0,20 dopo 12 partenze, 6,3 a 1 |
| G5 | nessuna partenza persa | nessuna su 22 |

Ventidue partenze sono circa due ore di macchina. Quelle della gara nuova, quindici, sono tornate in 14 minuti. Poi la gara nuova è stata rifatta da capo su altre macchine: 15 partenze su 15 identiche, nessuna persa.

**Che cosa dice la gara.** Dieci partenze su quindici sono pari esatti: lì la tolleranza in più non ha cambiato il livello finale. Delle altre cinque la sfidante ne vince quattro. Le tre vittorie grandi vengono dal ritmo, che passa da 37-61 a 96-98 punti: sono i tratti vuoti di cui si era lamentato chi ha giocato. Anche l'unica sconfitta, di 0,6 punti, viene dal ritmo. Negli altri aspetti il calo più grande è di 2 punti, in una partenza sola. La regola «tolleranza» di «Tetti al tramonto» passa a 0,20, e solo quella. Il giorno dopo la rivincita è finita pari: vedi ADR-038.

**Limiti.**

- Il verdetto poggia su cinque partenze che dicono qualcosa. Per una manopola che si può rimettere com'era basta; per credere a un giudice no.
- Il voto automatico non è ancora convalidato da chi gioca, e il progettista è simulato. La gara va rifatta con quello vero.
- Provare valori sempre più larghi finché uno vince è un modo per farsi ingannare: ogni gara può sbagliare fino a una volta su cinque. Qui ci si ferma.
- I risultati di una gara su un repository pubblico sono pubblici. I semi riservati restano protetti: la partenza si rifiuta di farli.
- GitHub ammette solo lavori legati al software del repository. Non è un posto dove far girare modelli, e non ha una scheda grafica gratuita.

**Alternative.** Google Cloud: serve quando un modello non sta nei 12 GB del PC, non per questi calcoli. Far scrivere i risultati direttamente nel repository: un passaggio in meno, ma un lavoro automatico con il permesso di cambiare il registro delle prove.

---

## ADR-038: una gara vinta si adotta, ma si conferma solo con una rivincita

**Stato:** Accettata il 2026-12-31.

**Contesto.** Il 30 dicembre perdonare 0,20 in un aspetto ha battuto 0,10, con cinque partenze che dicevano qualcosa (ADR-037). Lo standard dava per confermata una manopola appena vinta la gara. Il giorno dopo le due strade si sono riaffrontate su quindici partenze mai usate, con la regola da seguire scritta prima.

| | Previsione sigillata | Risultato |
|---|---|---|
| R1 | resta 0,20 (60%), troppo simili (32%), torna 0,10 (8%) | **troppo simili**: 0,3 a 1, dopo tutte e quindici |
| R2 | da 8 a 12 pari esatti | 12 |
| R3 | 0,20 avanti da 0 a 3 punti in media | **smentita**: indietro di 0,03 punti, cioè niente |

Sulle trenta partenze insieme: 22 uguali, 5 a favore di 0,20 e 3 contro, in media 0,85 punti in più. Il vantaggio visto nella prima gara era in buona parte fortuna. Se ne resta uno, è piccolo.

**Decisione.**

1. **Una gara vinta basta per girare una manopola**, perché si può tornare indietro. La regola però resta un'**ipotesi**.
2. **Diventa confermata solo dopo una rivincita vinta**, su partenze nuove, con il valore appena adottato nella parte del modo attuale. Lo standard lo controlla (`npm run rules`).
3. **Se la rivincita finisce pari** il valore resta, come ipotesi, e quella manopola non si tocca più finché non cambia qualcosa di importante. Qui: finché non c'è un progettista vero.
4. **Se la rivincita si perde** si torna indietro.

**Conseguenze.** Lo standard si contraddiceva: chiedeva per tutte le regole «una prova diversa da quella da cui è nata», tranne che per le gare. Ora vale per tutte. Una rivincita su GitHub costa circa dieci minuti di attesa e niente altro.

**Limiti.** Anche la vittoria di 0,10 su 0,02 non ha mai avuto una rivincita. Il giudice è sempre il voto automatico, non ancora convalidato da chi gioca.

**Alternative.** Alzare l'asticella della prima gara a 20 a 1: servirebbero molte più partenze, e i pari esatti non dicono niente. Tornare a 0,10 perché la rivincita è pari: la regola scritta prima diceva di no, e cambiarla dopo aver visto i numeri è proprio ciò che si vuole evitare.

---

## ADR-039: prima di dire «difficile», guardare che cosa si poteva percepire

**Stato:** Accettata il 2026-12-31.

**Contesto.** Dopo sei partite il responsabile del progetto propone di valutare che cosa si vede con inclinazioni diverse della telecamera, e una musica che inviti al ritmo giusto. Chiede poi che considerazioni di questo tipo le faccia la squadra da sola, in qualunque progetto. Le misure danno ragione al punto di partenza: gli errori hanno un meccanismo preciso, che la parola «difficile» avrebbe nascosto ([ricerca 005](ricerche/005_vista_e_ritmo.md)).

**Decisione.**

1. **Davanti a un errore di chi usa il risultato si fanno quattro domande, in ordine:** lo strumento ha letto bene? se ne poteva accorgere? che cosa ha fatto di diverso da quando gli riesce, nello stesso punto? è difficile perché lo vogliamo?
2. **Ogni progetto dice in quali condizioni si userà, e che cosa si percepisce in ciascuna.** È l'ottava domanda della carta, e lo standard la controlla.
3. **Ciò che si vede, si sente e si tocca deve invitare alla stessa cosa.** Vale per una musica e una corsa, come per un pulsante e la sua etichetta.
4. **L'idea di una persona diventa un'ipotesi** con misura, avversario banale e smentita, e chi l'ha proposta sa com'è finita.

Il testo sta in [`10_regole_di_progetto.md`](10_regole_di_progetto.md), §3, che gli agenti consultano. In M2 entra nel lavoro del Critic (domande 1-3) e del Director (domanda 4).

**Per «Tetti al tramonto»** restano ipotesi da provare: V1 e V2 sulla telecamera, M1 sul ritmo. Nessuna è ancora una regola.

**Limiti.** Le quattro domande nascono da un caso solo. Se un secondo progetto non le trova utili, si tolgono. Che gli inviti siano coerenti, per ora, lo giudica chi guarda: non c'è una misura generale.

---

## ADR-040: la squadra ascolta sempre e non aspetta mai

**Stato:** Accettata il 2026-12-31. Corregge ADR-009, dove il mandato era l'unico ingresso umano.

**Contesto.** ADR-009 voleva evitare che la squadra restasse ferma in attesa di un'approvazione. È ancora giusto. Ma confondeva «non aspettare la persona» con «non ascoltarla». Il mandato di «Tetti al tramonto» era una frase; quasi tutto ciò che lo ha migliorato è arrivato dopo, a metà lavoro. Il responsabile del progetto trova riduttiva la vecchia regola, e chiede un punto d'ingresso: dialogare con un agente che informa la squadra, per avviare un progetto e per correggere la rotta mentre cresce.

**Decisione.**

> Il mandato delimita il lavoro. La persona può parlare in qualsiasi momento. La squadra ascolta sempre e non aspetta mai.

1. **Un ruolo nuovo, il Producer**, è l'unico che parla con la persona. Non progetta e non giudica: ascolta, traduce, riferisce. Gli altri continuano a non parlarsi (ADR-012): il Producer scrive sulla lavagna come tutti.
2. **Un progetto nuovo nasce da una conversazione.** Il Producer fa le otto domande della carta, una alla volta, proponendo lui una risposta quando può. Alla fine mostra mandato e carta: si parte quando la persona conferma.
3. **Durante il lavoro ogni messaggio diventa una di cinque cose**, e il Producer dice quale:

| Che cosa dice la persona | Che cosa diventa | Quando ha effetto |
|---|---|---|
| una **decisione** («niente nemici») | nuova versione del mandato o della carta | dal compito successivo |
| un'**osservazione** («qui mi annoio») | un fatto, di cui si cerca la causa (ADR-039) | alla prossima scelta del Director |
| un'**idea** («musica a tempo») | un'ipotesi con misura e smentita | quando la prova è pronta |
| una **domanda** | una risposta dal registro, con le fonti | subito |
| un **fermo** | pausa o fine | subito |

4. **Le parole originali si conservano sempre**, accanto alla traduzione. Se il Producer ha capito male, si corregge quella.
5. **Ogni indicazione ha un seguito visibile:** ricevuta, in prova, adottata, scartata e perché.
6. **Se un'indicazione va contro le misure**, una decisione vince sempre: la squadra dice quanto costa e poi la esegue. Un'osservazione si mette alla prova.
7. **I controlli restano controlli.** Un «mi piace» non fa passare un livello che non si può finire. Il Producer non può approvare un risultato né vedere le suite riservate.

**In che ordine si costruisce.** Subito, senza modello: si scrive l'indicazione e si sceglie il tipo con un tocco (ADR-041). In M2 il Producer, come prova del modello locale: trasformare una frase in una delle cinque cose. I messaggi veri di questo progetto, con ciò che ne è nato, sono un buon esame; restano fuori dal repository pubblico.

**Limiti.** Finora questo lavoro lo ha fatto un modello molto più grande di quello previsto in locale. Se quello piccolo traduce male, la persona se ne accorge solo perché vede la traduzione: per questo il punto 4 non è un dettaglio. E chi ascolta sempre rischia di inseguire l'ultima frase sentita: per questo un'osservazione non è subito una regola.

**Alternative.** Parlare con ogni agente: più diretto, ma le indicazioni si contraddirebbero e nessuno ne terrebbe il filo. Modificare a mano mandato e regole: resta possibile, ma chiede di conoscerne il formato.

---

## ADR-041: la plancia, un posto solo per vedere e guidare lo studio

**Stato:** Accettata il 2026-12-31.

**Contesto.** Il responsabile del progetto vuole un vero ambiente di lavoro: il quadro generale sempre visibile, che cosa fanno gli agenti adesso, a che punto è la roadmap, i documenti, i filmati e le registrazioni, e la possibilità di spegnere il computer durante un lavoro lungo e riprendere dopo. Finora ogni cosa aveva il suo comando e la sua cartella.

**Decisione.** `npm run plancia` apre una pagina sul proprio computer.

1. **Non ha una memoria sua.** Tutto si ricava ogni volta dai file veri: registro del kernel, roadmap, regole, prove, cartelle. Se la plancia sbaglia o si perde, non si perde niente; e non può raccontare una storia diversa da quella dei registri.
2. **Il quadro resta sempre in vista:** fase, chi sta lavorando, tasto per fermare e riprendere. Il resto sta in sei schede:

| Scheda | Che cosa risponde |
|---|---|
| Adesso | che cosa fa ciascuno, le fasi, come cresce il voto e perché, il diario, che cosa ha imparato, le preferenze |
| Strada | quali tappe sono fatte, dove siamo, che cosa manca |
| Filmati | video, partite registrate, musica, il gioco |
| Scritti | documenti, decisioni, ricerche e lezioni, con i rimandi che funzionano |
| Sapere | di quali strumenti ci si può fidare, regole e ipotesi, gare |
| Parla | un'indicazione alla squadra, e com'è finita (ADR-040) |

3. **Filmati e registrazioni prima delle immagini ferme.** Una partita registrata vale più di un video: si rigioca identica e si misura.
4. **Chi ferma è chi fa ripartire.** Se in pausa l'ha messa la persona, aspetta lei. Se si è spento il computer, o si è chiusa la plancia, alla riapertura riparte da sola. Il tempo a computer spento non conta come lavoro.
5. **Avvia comandi che si usano anche da soli.** Studio, gare e raccolta delle prove non sanno che la plancia esiste: ascoltano solo una richiesta di pausa. Se lei sparisce, si fermano da soli.
6. **Un progetto alla volta per computer,** perché la scheda grafica è una sola.
7. **Si apre solo dal proprio computer.** Con `--lan` anche dai dispositivi di casa, con una chiave. Serve soltanto ciò che è in catalogo, e accetta ordini solo dalla propria pagina.
8. **`--snapshot` ne salva una copia da guardare altrove,** senza comandi.
9. **Ciò che dice la persona resta fuori dal repository,** in `runs/`.

**Che cosa si è visto provandola.** Pausa in meno di un secondo durante la creazione, e ripresa dallo stesso punto. Le prove hanno trovato tre difetti: chiudere la plancia contava come una pausa voluta; dopo una pausa notturna si ricominciava un lavoro già finito; mentre riviveva le partite, la chiusura aspettava quindici secondi. Corretti, ciascuno con una prova.

**Limiti.** Le indicazioni si salvano, ma finché non c'è il Producer le legge solo chi sviluppa. Un mandato nuovo si scrive ancora a mano. Non è un editor: i livelli non si modificano da qui. Su Windows va ancora provata a mano; le prove automatiche ci girano.

**Alternative.** Un programma da installare: più lavoro, e dal telefono non si vedrebbe. Un servizio in rete: contro il lavoro in locale. Un cruscotto già pronto per agenti: mostra chiamate e token, non tappe, partite e motivi.

---

## ADR-042: quando si crea, quando si sogna, quando ci si ferma

**Stato:** Accettata il 2026-12-31. Corretta da ADR-043: i tempi in minuti non ci sono più, decidono le fasi del progetto.

**Contesto.** La specifica diceva che la notte comincia a lavoro finito e non dipende dall'orologio. Mancava il resto: che cosa fa addormentare prima, quanto si dorme, che cosa sveglia, che cosa succede se si spegne il computer. Il responsabile del progetto chiede di regolare il ciclo.

**È un'analogia.** Il responsabile del progetto precisa che il computer di notte è spento. Giorno e notte, veglia e sonno sono due modi di lavorare: si alternano nelle ore in cui il computer è acceso, a qualsiasi ora, anche più volte in una sessione.

**Decisione.** Non decide l'orologio, decide la **stanchezza**.

| Ci si addormenta quando | Regola |
|---|---|
| lo chiede la persona | `S1_asked` |
| il lavoro del giorno è finito | `S1_finished` |
| si è già cambiato approccio e non si va avanti | `S1_stuck` |
| ci sono 10 sorprese da capire: prove nuove, indicazioni, compiti messi da parte | `S1_full` |
| si crea da 2 ore, sommate anche tra sessioni diverse | `S1_tired` |

Le ultime tre valgono solo dopo almeno 30 minuti di veglia, altrimenti si passerebbe il tempo ad addormentarsi e svegliarsi. Le due ore servono a far stare almeno un sogno in una normale sessione al computer: con le otto della prima stesura non si sarebbe sognato quasi mai.

**Il sonno va a cicli,** e in ogni ciclo ci si allontana un po' di più da ciò che è successo: **rivivere** le partite, **variare** una cosa alla volta, **immaginare** soluzioni mai viste. Al **risveglio** si racconta che cosa si è trovato.

| Ci si sveglia quando | Regola |
|---|---|
| lo chiede la persona | `S2_asked`, subito |
| un ciclo non ha trovato niente di nuovo | `S2_empty` |
| si è dormito un quarto del tempo di veglia, almeno 20 minuti | `S2_rested`, a fine ciclo |

**Tre regole che non si negoziano.**

1. **Il sogno propone, il risveglio verifica** (ADR-025). Sognando non si toccano livello migliore, regole e mandato.
2. **La pausa non è sonno.** Non succede niente e non conta. Il computer si può spegnere anche a metà di un sogno: si riprende da lì.
3. **Si sogna anche quando è andata bene.** Un lavoro finito è il materiale migliore da studiare.

**Che cosa c'è già.** Le regole (`method/rhythm.ts`, che non sa che cosa si costruisce) e un sonno vero ma povero: rivive le partite registrate e aggiorna la fiducia negli strumenti, varia con le gare aperte, racconta al risveglio. **Immaginare arriva con M4,** con il Dreamer.

**Limiti.** Tutti i numeri sono valori iniziali, scelti a ragionamento. Mentre lo studio lavora, la persona può voler usare il computer: per ora si mette in pausa a mano; accorgersene da soli è da valutare in M2, quando ci sarà un modello sulla scheda grafica. In M4 si confrontano ritmi diversi a parità di tempo totale; se dormire non aiuta, si dorme meno. L'analogia con il sonno guida le domande, non dimostra le risposte.

**Alternative.** Un orario fisso: il computer a quell'ora può essere spento, e si dormirebbe anche senza niente da sognare. Sognare in parallelo mentre si crea: su una sola scheda grafica i due lavori si rallenterebbero a vicenda.

---

## ADR-043: si impara quando c'è qualcosa da imparare, e si lascia il computer a chi lo usa

**Stato:** Accettata il 2026-12-31. Corregge ADR-042 su richiesta del responsabile del progetto.

**Contesto.** Il responsabile del progetto precisa: «il giorno è lo sviluppo, la notte è l'apprendimento. Non devono per forza avere tempi predefiniti rigidi, magari pilotati e pianificati in base a fasi di sviluppo? Può funzionare anche mentre il PC è in uso e adattarsi in base al carico di CPU e GPU oppure gestire nelle preferenze.» ADR-042 diceva già che non decide l'orologio, ma metteva comunque dei minuti: almeno 30 di veglia, 2 ore al massimo, un quarto del tempo a dormire. Numeri scelti a ragionamento, senza una ragione legata al lavoro.

**Decisione, prima parte: decidono le fasi.** Un progetto ha un **piano** (`plan.json`): le fasi in cui si sviluppa, la misura che dice quando ciascuna è finita, e **la domanda da cui si vuole imparare**. La domanda si scrive prima, perché chi la sceglie dopo aver visto i risultati trova sempre una risposta comoda.

| Ci si ferma a imparare quando | Regola |
|---|---|
| lo chiede la persona | `L1_asked`, sempre |
| il lavoro è finito | `L1_finished` |
| è finita una fase del piano | `L1_step` |
| ci si è bloccati, e non è un blocco già studiato | `L1_stuck` |
| ci sono 10 scoperte nuove da capire | `L1_full` |

| Si torna a sviluppare quando | Regola |
|---|---|
| lo chiede la persona | `L2_asked`, subito |
| un giro non ha trovato niente di nuovo | `L2_empty` |
| è finito il tempo concesso dal mandato (`dream_budget`) | `L2_budget` |

Nessuna regola guarda da quanto si lavora. L'unico tempo rimasto è un tetto di spesa, deciso da chi scrive il mandato. Un progetto senza piano funziona lo stesso: impara agli intoppi, alle scoperte e alla fine. **Una fase senza misura la giudica una persona:** il motore non può dichiararla finita.

**Seconda parte: si impara dal lavoro appena fatto.** Provando il ritmo nuovo è venuto fuori un difetto di quello vecchio: ci si fermava con la domanda giusta e non si imparava niente, perché si studiavano solo le partite delle persone. Ora ogni volta comincia da una **retrospettiva** (`agent-runtime/src/retrospect.ts`), che non chiede niente a un modello: conta dal registro quale aspetto è costato più tentativi, che cosa si è perso per guadagnare altro e perché si è scartato, poi rimisura da capo per vedere se il guadagno è vero. Quelle che scrive sono osservazioni su questo lavoro: per diventare regole passano dall'esame di tutte le altre (docs/10).

**Terza parte: il computer è di chi lo usa.** Tre preferenze, che valgono per il computer e non per il progetto (`runs/preferenze.json`, dalla plancia):

| Mentre usi il computer | Che cosa fa |
|---|---|
| **Lavora, ma cede il passo** (di serie) | i comandi dello studio hanno una precedenza più bassa di tutti gli altri programmi |
| Lavora solo se il PC è libero | si ferma se gli **altri** usano metà del processore o il 30% della scheda grafica per tre letture di fila, una ogni 15 secondi; riprende da solo dopo quattro letture sotto un quarto e il 15% |
| Va al massimo | precedenza normale, più cose insieme |

Il lavoro dello studio non conta come computer occupato, nipoti compresi: altrimenti si fermerebbe da solo. Tra occupato e libero c'è una zona di mezzo, per non fermarsi e ripartire di continuo. Se la persona dice «riprendi lo stesso», vale finché il computer non si libera. Si può anche scegliere di imparare solo a lavoro finito, o solo a richiesta.

**Quarta parte: nessuna macchina dedicata.** L'idea iniziale era un computer in più che lavorasse di notte. Il responsabile del progetto la giudica improbabile nella pratica: DreamForge deve stare in un PC di tutti i giorni. Quindi:

- **il lavoro è fatto di pezzi brevi, che si interrompono e si riprendono.** Vale per ogni attività nuova, non solo per quelle di oggi: se dura ore e non si può interrompere, non entra;
- **il computer si può spegnere, mandare in sospensione o usare per altro in qualsiasi momento,** senza avvisare. Le ore in sospensione non contano come lavoro né come apprendimento;
- **ciò che non ha bisogno della scheda grafica può girare altrove:** le gare vanno già sulle macchine gratuite di GitHub a PC spento (ADR-037). Chi un giorno avrà una seconda macchina potrà usarla allo stesso modo: è un aiuto, mai un requisito;
- **la memoria della scheda grafica non è tutta nostra.** Il budget della specifica (§6.2) suppone un desktop quasi vuoto. Con M2 si misura quanta ne resta davvero, si sceglie il modello di conseguenza, e quando si lascia il computer si libera anche la memoria.

**Che cosa resta di ADR-042.** Il sogno propone e il risveglio verifica; la pausa non è apprendimento; si impara anche quando è andata bene; i giri si allontanano dai fatti un po' alla volta: rivivere, variare, immaginare. Giorno, notte, veglia e sogno restano le analogie da cui l'idea nasce: nel codice e nella plancia si dice «sviluppo» e «apprendimento».

**Che cosa si è visto provandolo.** Sul prototipo, dall'inizio alla fine: quattro fasi, quattro domande, 26 versioni. Dopo la seconda, alla domanda «quale aspetto è migliorato a spese di un altro?» la retrospettiva risponde che il ritmo è costato 5,1 punti di difficoltà. Nella terza, 68 tentativi su 89 sono andati al ritmo. I guadagni rimisurati sono veri in tutte e quattro. Con il processore occupato da altri programmi lo studio si è fermato dopo 47 secondi e ha ripreso da solo, 75 secondi dopo che si era liberato.

**Limiti.** Il piano per ora lo scrive chi sviluppa; da M2 lo propone il Director, e la persona può cambiarlo. Le lezioni le legge la persona: entrano nel contesto degli agenti con M2, come ipotesi. La retrospettiva risponde con ciò che sa contare: alcune domande, come «dove il voto e chi gioca non sono d'accordo?», avranno risposta solo con le partite. Le soglie del carico sono valori iniziali. **La lettura della scheda grafica non è ancora stata provata su una scheda vera**; su Mac non c'è. Con un modello sulla scheda (M2) la memoria occupata conterà più dell'uso: quando serve a un altro programma si potrà imparare con il solo processore, invece di fermarsi.

**Alternative.** Tarare meglio i minuti: resterebbero numeri senza un motivo. Imparare di continuo mentre si sviluppa: con una sola scheda grafica i due lavori si rallentano, e non ci sarebbe un momento in cui tirare le somme. Una macchina dedicata, comprata o a noleggio: toglierebbe il problema a chi può permettersela, e lo lascerebbe a tutti gli altri. Capire se la persona è al computer da mouse e tastiera: è un controllo su di lei, e un filmato si guarda senza toccare niente; il carico dice ciò che serve senza spiarla.

---

## ADR-044: il gioco gioca sé stesso, con limiti umani

**Stato:** Accettata il 2026-12-31. Precisa la «mano veloce» di ADR-029.

**Contesto.** Il responsabile del progetto ricorda che Cymatica prevede algoritmi perché il gioco giochi sé stesso, e propone di farlo anche qui, a vantaggio di entrambi. Il nostro giocatore simulato conosce ogni misura, sceglie in anticipo una tecnica e ci aggiunge errori a caso. È stato smentito su dove si cade (1.013 a 1 contro), e sa giocare solo ai salti: ogni gioco nuovo ne chiederebbe un altro. La prova di ciò che segue è nella [ricerca 006](ricerche/006_un_giocatore_che_vede.md).

**Decisione.**

1. **Un giocatore solo per ogni gioco** (`engine-core/web/src/play/player.ts`). Vede in ritardo, si accorge delle cose nuove dopo un po', immagina poco avanti, sceglie, sbaglia con l'occhio e con la mano. Non conosce il futuro. Un test vieta che nomini un gioco.
2. **Ogni gioco gli dà tre cose:** che cosa si vede, quali mosse esistono, quanto si è contenti di dove si arriva. Diventano parte di ciò che un progetto nuovo deve avere, come le regole e l'esportazione: **un gioco che non sa giocarsi non si può migliorare da solo.** Per i giochi di salti c'è `jumper.ts`.
3. **I limiti sono del progetto** (`player.json`), tarati su partite vere. Dopo la taratura non si toccano: si giudicano su partite nuove, e quelle usate per tarare non contano. Per il metodo è la **versione 2** dello strumento «sa dove si cade»: riparte da zero, e l'asticella è più alta.
4. **Serve a confrontare, non a promettere.** Dice «qui si cade più che lì». Non dice se ci si diverte, se si capisce dove andare, o quante persone ce la faranno. Finché non è convalidato, nessun livello si sceglie solo per lui.
5. **Un livello non si butta senza un secondo parere.** Quando il verificatore dice «non si può finire», prova il giocatore senza limiti: se arriva in fondo, la sua partita registrata è la dimostrazione. Nell'ultimo lavoro sul prototipo quattro livelli su quattro erano stati scartati per errore. **Collegato il 2026-12-31** (`play/second_opinion.ts`): i quattro livelli ora passano, in 2-7 secondi ciascuno, e quelli impossibili davvero restano bloccati con lo stesso motivo. A volte il vecchio giocatore sapeva fare ogni passaggio, ma dopo un salto si metteva nel punto sbagliato: basta la partita dell'altro per rimetterlo in strada. Dove proprio non sa fare un passaggio, lo rifà guardando l'altro, con gli stessi errori: su 43 passaggi che si possono misurare nei due modi la riuscita media è 0,77 invece di 0,83, quindi un po' più severa. Chi rimisura un lavoro vecchio con `--measure` troverà queste differenze.

**Che cosa cambia per gli altri giocatori di ADR-029.** Niente: gli occhi lenti guardano l'immagine e dicono se si capisce, l'estraneo prova il gioco finito. Questo gioca migliaia di partite in fretta.

**Limiti.** Una persona, un gioco, un dispositivo. Una partita costa circa 5 secondi di calcolo contro i pochi centesimi di quello di prima: il voto automatico continua a usare il vecchio, e questo si chiama per le domande che contano. Conosce la strada, e se ne accorge solo in ritardo.

**Alternative.** Addestrare una rete a giocare: impara a vincere, non a sbagliare come una persona, e si rifà a ogni cambio di regole. Un modello linguistico che gioca: troppo lento per un salto di 0,75 secondi. Tarare ancora quello di prima: non vede, quindi non può sbagliare perché ha visto male, ed è così che si sbaglia.

---

## ADR-045: le skill insegnano, il kernel governa

**Stato:** Accettata il 2027-01-01. Precisa ADR-004 (MCP) e ADR-014 (scala dei miglioramenti).

**Contesto.** Il responsabile del progetto propone di dare all'harness una serie di skill e di server MCP, nostri o di altri, per strutturare e governare meglio la squadra. Una skill, nel formato comune [F75], è una cartella con un testo che spiega come si fa una cosa; l'agente la legge quando gli serve. Le prove dicono tre cose:

- **Aiutano, soprattutto i piccoli.** In media +16 punti. Un modello piccolo con le skill supera uno grande senza: 27,7% contro 22,0% [F70]. Noi abbiamo 12 GB.
- **Poche e brevi.** Con due o tre il guadagno è di 18,6 punti, con quattro o più di 5,9. Quelle «complete» peggiorano il lavoro, e 16 compiti su 84 vanno peggio con una skill che senza [F70].
- **Scritte dal modello e basta non servono; affinate a forza di prove sì**, fino a superare quelle scritte da persone [F70, F71].

**Decisione.**

1. **Una skill è un consiglio.** Chi lavora può non seguirla. Ruoli, permessi e veti restano nel kernel e nel verificatore. Una skill che chiede permessi da sola (`allowed-tools`) non passa. Lo si è visto il 2027-01-01: di 26 consegne di Haiku, in 11 l'agente ha provato a usare strumenti che non c'entravano, fino alla shell del computer del responsabile del progetto. Nella terza prova l'elenco di quelli ammessi era scritto nelle istruzioni: 7 su 20 lo hanno ignorato. **Ciò che un agente non deve fare non deve poterlo fare:** gli strumenti si tolgono, non si vietano a parole.
2. **Tre parole per tre cose**, che finora si chiamavano tutte «skill»:

| Parola | Che cos'è | Dove |
|---|---|---|
| **funzione geometrica** | un calcolo del motore, come `place_on_surface` | nel contratto si chiama ancora `call_skill`: cambiarlo renderebbe illeggibili i registri già scritti. Si rinomina alla prima versione incompatibile del contratto |
| **ricetta** | una sequenza riutilizzabile di operazioni del contratto | M4, scala di ADR-014 |
| **skill** | un testo che insegna un modo di lavorare | `SKILL.md`, da oggi |

3. **Ogni skill ha una scheda in `skills.json`**: per chi è, da dove viene, quale versione, quale errore osservato la rende utile, che cosa la smentirebbe, quali prove ha vinto. `npm run skills` controlla ciò che una macchina può controllare, e i test lo rifanno a ogni modifica.
4. **Non cambia di nascosto.** La scheda contiene l'impronta della cartella. Una virgola diversa e il controllo fallisce; accettare il cambiamento (`--accept`) alza la versione, **azzera le prove vinte** e la rimette in prova.
5. **Quelle di altri sono codice sconosciuto.** Su 31.132 skill pubbliche il 26% aveva almeno una vulnerabilità, e chi le scrive per rubare dati esiste davvero [F72]. Quindi: si copiano da un commit preciso, con licenza; qualcuno le legge per intero e scrive che cosa ha trovato; si prende il testo, non i programmi; niente caratteri invisibili né commenti nascosti. Le nostre seguono le stesse regole, tranne la lettura.
6. **Restano in uso solo se vincono.** Prima ancora di scriverne una si fa fare il compito senza, due o tre volte: se riesce già, non c'è niente da insegnare. Si scrivono sugli errori visti, e si giudicano **su un compito nuovo**, non su quello da cui sono nate. Nel compito c'è sempre anche un errore di cui la skill non parla. Nascono «in prova». Passano a «in uso» dopo un confronto con e senza, sugli stessi compiti. Chi perde va tra le ritirate, con il motivo.
7. **Al massimo tre per ruolo.** Nello studio interno le sceglie il kernel, come già fa con le regole, e il registro scrive quali c'erano in ogni tentativo. Da M2.
8. **MCP: pochi, e solo per chi sviluppa.** Dentro lo studio si resta alle chiamate dirette (ADR-004): la sola descrizione di uno strumento occupa 200-500 token, e con molti strumenti i modelli piccoli scelgono male [F73]. Per chi sviluppa: i documenti (`studio`, c'è già), poi il gioco (provare, far giocare, filmare) e la musica di Cymatica, ognuno sopra un comando che esiste. Uno di altri si collega solo con un compito preciso, a versione fissa, con il minimo dei permessi.

**Skill o regola?** Una **regola** dice che cosa deve risultare, e una macchina la può spesso controllare. Una **skill** dice come ci si arriva. Se qualcosa si può controllare da soli non va in una skill: si automatizza.

**Dove stanno.** In `skills/`, e le legge il kernel, da M2. Non in `.claude/skills/`, dove Claude Code le caricherebbe da solo: a un modello capace quelle provate finora non servono. Se un giorno ne servirà una a chi sviluppa andrà lì, perché Claude Code legge solo quella cartella; diversi altri strumenti cercano in `.agents/skills/` [F75].

**Che cosa si è provato** il 2027-01-01, in tre riprese ([ricerca 008](ricerche/008_prova_delle_skill.md)):

- **A un modello capace non servono.** Sonnet: venti consegne perfette su venti, con e senza.
- **A uno piccolo una serve.** `da-osservazione-a-regola`, riscritta sugli errori di Haiku e giudicata su un compito nuovo: 7,0 su 7 contro 4,8. **È in uso,** e andrà riprovata con il modello locale.
- **L'altra no.** `chiudi-modifica` è ritirata: il guadagno non è provato, e c'è un indizio che **chi segue un elenco guardi meno il resto.** Un errore di cui la skill non parlava l'hanno nominato tutti, ma l'hanno corretto in 2 su 5 con la skill e in 5 su 5 senza.

**Limiti.** Le prove citate riguardano agenti da terminale con modelli commerciali, non un modello locale che progetta livelli. I limiti di 500 parole e tre skill per ruolo sono *valori iniziali*. Il controllo non capisce il testo: una skill cattiva scritta in chiaro la ferma solo chi la legge. L'effetto sullo studio si misura con il modello vero, in M2.

**Alternative.** Mettere tutto in `AGENTS.md`: si legge sempre per intero, anche quando non serve, e i file lunghi in media non aiutano [F58]. Installare una raccolta pubblica: molte skill insieme, scritte per altri, senza sapere quali servono. Governare con le skill: chi governa non può essere un consiglio.
