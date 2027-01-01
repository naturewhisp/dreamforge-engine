# Specifica tecnica
# DreamForge Engine: motore grafico guidato da agenti autonomi

**Versione:** 2.2 (vicoli ciechi, misure reali del modello, prove con persone a regole fissate prima)
**Data:** 2026-12-27
**Ambiente vincolante:** Windows, singola workstation, GPU con 12 GB di VRAM, 64 GB di RAM, SSD NVMe

Le sigle `[F1]`, `[F2]`... rimandano a `05_ricerca_e_fonti.md`. I numeri indicati come *valore iniziale* sono ipotesi di partenza da calibrare con le misure, non risultati.

---

## 1. Che cosa costruiamo

DreamForge è uno **studio di sviluppo formato da agenti AI**. Da una frase studia un concept, progetta un livello 3D, lo verifica, lo prova e lo migliora, **prendendo da solo tutte le decisioni**. La persona assegna una missione e dei limiti, poi gioca il risultato. Non approva i singoli passi e non viene interpellata durante l'esecuzione.

Il risultato è un **livello giocabile nel browser**: ci si muove, si salta, si evitano pericoli, si raggiunge un traguardo.

Il sistema ha quattro parti:

1. **un motore deterministico**, che applica modifiche, simula il gioco, misura e disegna;
2. **un giocatore simulato**, che dimostra che il livello si può finire e misura quanto è difficile;
3. **una squadra di agenti**, che cura ogni aspetto del design;
4. **un ciclo "dream"**: di giorno la squadra crea, di notte rivive ciò che ha creato e impara per il giorno dopo (§7).

### 1.1 Il principio centrale

> Gli agenti decidono tutto ciò che è decidibile. Il motore stabilisce ciò che è vero.

Autonomia non significa assenza di regole: ogni agente svolge da solo il proprio compito, nel proprio ruolo e con i propri vincoli. E regge solo se chi decide non può ingannare se stesso. Un agente può scegliere dove mettere una sedia, quando rinunciare a un'idea o quale strategia provare. Non può dichiarare che la sedia poggia a terra, o che un salto è fattibile: quello lo misura il motore.

### 1.2 Dove sta il valore

Strumenti con cui un agente può pilotare una scena 3D ormai esistono, incluso un server MCP ufficiale per Blender [F21]. Un altro renderer comandabile da un LLM non sarebbe una novità. I tratti distintivi di DreamForge sono quattro:

- da una frase a un livello giocabile, senza approvazioni;
- **miglioramento progressivo in ogni aspetto**, con la prova che ogni versione è migliore della precedente (§4.8);
- ogni decisione verificata, motivata e rigiocabile;
- tutto in locale su 12 GB.

Quando una scelta tecnica non serve a uno di questi punti, va rimandata.

### 1.3 Fuori perimetro

- Un gioco completo, con storia, personaggi, più livelli collegati e salvataggi. Il traguardo è un solo livello ben fatto.
- Editor visuale, asset fotorealistici, plugin marketplace, multigiocatore.
- Modifica autonoma del codice sorgente del motore. In questa versione gli agenti agiscono su concept, livelli, strategie, memoria, skill e prompt. Le meccaniche nuove le aggiunge chi sviluppa il motore; gli agenti scelgono quali usare e come combinarle.
- Servizi cloud obbligatori.

---

## 2. Autonomia

### 2.1 Livello di riferimento

Usiamo la scala a cinque livelli di Feng, McDonald e Zhang, basata sul ruolo della persona: operatore, collaboratore, consulente, approvatore, osservatore [F14]. DreamForge punta al quinto per ciò che si decide da soli: la persona **non approva i passi**. Non è però muta: **la squadra ascolta sempre e non aspetta mai** (ADR-040).

| Momento | Che cosa fa la persona | Che cosa fanno gli agenti |
|---|---|---|
| Prima | racconta che cosa vuole e conferma il mandato | il Producer fa le domande |
| Durante | può guardare, dare indicazioni e fermare tutto | decidono ed eseguono, senza aspettarla |
| Dopo | legge il report, cambia il mandato se vuole | avviano il ciclo dream |

### 2.2 Il mandato

Il mandato delimita il lavoro, e solo una persona può cambiarlo. Nasce da una conversazione con il Producer, o si scrive a mano. Le indicazioni date durante il lavoro entrano nel registro, dove la squadra le trova (ADR-040). Contiene missione, obiettivi numerici facoltativi, limiti verificabili e budget. Il formato è in `04_contratti_dati.md`, §9. Più mandati possono stare in coda: finito uno, il sistema passa al successivo.

Una missione vaga è ammessa. Interpretarla è una decisione strategica del Director, che registra l'interpretazione scelta e quelle scartate.

### 2.3 Nessuna attesa

Il sistema non resta mai fermo in attesa di una persona. Quando un compito non si riesce a chiudere, viene **parcheggiato** con la sua storia e la squadra passa ad altro. I compiti parcheggiati finiscono nel report e nel materiale di studio del ciclo dream.

### 2.4 I limiti dell'autonomia

Poche cose sono fuori dalla portata degli agenti. Non richiedono un permesso: sono tecnicamente inaccessibili.

| Che cosa | Perché |
|---|---|
| Kernel e verificatore | chi viene giudicato non può modificare il giudice |
| Suite di controllo riservata (holdout) | se gli agenti la vedono, smette di misurare |
| Mandato e budget | definiscono il perimetro |
| Rete, shell, file fuori dall'area di lavoro | un lavoro lungo senza supervisione amplifica qualsiasi errore |

Il motivo è concreto. La manipolazione del valutatore è un rischio documentato negli agenti che ottimizzano una metrica [F9], e l'auto-addestramento può ridurre la sicurezza di un modello anche a partire da dati innocui [F10].

Gli agenti possono comunque **proporre** nuovi controlli in forma dichiarativa (§7.3). Un controllo proposto può rendere la verifica più severa, mai più permissiva.

---

## 3. Architettura

```text
        Mandato (persona)                      Report (persona)
              |                                      ^
              v                                      |
  +---------------------------------------------------------------+
  |  KERNEL (deterministico, nessun modello AI)                   |
  |  turni, permessi, budget, regole di decisione, registro       |
  +---------------------------------------------------------------+
        ^ proposte                 | viste filtrate della lavagna
        |                          v
  +---------------------------------------------------------------+
  |  AGENTI (ruoli sullo stesso modello locale)                   |
  |  Director | Architect | Critic | Dreamer | Challenger         |
  +---------------------------------------------------------------+
                                   
  +----------------------+     +----------------------------------+
  |  ENGINE              |     |  LAVAGNA (SQLite)                |
  |  scena, delta        |     |  compiti, tentativi, decisioni,  |
  |  verificatore        |     |  misure, conoscenza              |
  |  renderer            |     +----------------------------------+
  +----------------------+
     Il kernel chiama l'engine e scrive sulla lavagna.
     Gli agenti non fanno direttamente nessuna delle due cose.
```

### 3.1 Tre regole di dipendenza

1. `engine-core` non dipende da `agent-runtime` e funziona senza AI.
2. Gli agenti non parlano tra loro: leggono la lavagna e consegnano proposte al kernel.
3. Solo il kernel modifica lo stato.

### 3.2 Perché una lavagna e non una chat tra agenti

La cooperazione passa da uno stato condiviso e strutturato. Le ragioni:

- in un confronto su un ambiente interattivo, un sistema con modifiche validate da un kernel deterministico ha avuto più successi di due alternative e usato meno token per ogni successo [F3];
- architetture a lavagna con agenti che si offrono volontari hanno superato schemi con un controllore rigido in compiti di ricerca dati [F4];
- tutto ciò che accade resta ispezionabile e rigiocabile.

C'è un limite noto, e pesa: in quello stesso studio il kernel validava la forma, ma accettava il 43% delle affermazioni false scritte in formato corretto [F3]. **Per questo la validazione dello schema non basta e il verificatore geometrico è un componente centrale.**

### 3.3 Repository

```text
dreamforge-engine/
  contracts/        # schemi, esempi, catalogo classi, suite di conformità
  engine-core/
    web/            # prima implementazione: TypeScript, Three.js, Rapier
    native/         # eventuale implementazione Rust (ADR-003)
  agent-runtime/
    kernel/         # turni, permessi, regole, budget, registro
    roles/          # prompt, viste e schemi di uscita dei ruoli
    inference/      # collegamento al server del modello
    dream/          # ciclo offline
  examples/         # scene minime riproducibili
  benchmarks/       # suite di validazione e misure
  tools/            # VRAM, validatore, report
  docs/
```

La suite riservata non sta nel repository di lavoro degli agenti (§7.4).

---

## 4. Gli agenti e le decisioni

### 4.1 Ruoli

Un ruolo è formato da quattro elementi: un prompt, una vista della lavagna, uno schema di uscita e dei permessi. **Non è un modello separato**: su 12 GB tutti i ruoli usano a turno lo stesso modello.

| Ruolo | Decide | Vede | Produce |
|---|---|---|---|
| **Ricercatore**, da M3 e fuori dalla missione (ADR-026) | quali fonti contano per una domanda | la domanda, la rete | scheda di ricerca, non fidata |
| **Producer**, da M2 (ADR-040) | che cosa ha voluto dire la persona | la conversazione, il registro, **non** le suite riservate | decisioni, osservazioni e ipotesi con le parole originali |
| **Director** | concept, priorità tra gli aspetti, quando abbandonare | mandato, riepilogo dei compiti, budget residuo | compiti, decisioni strategiche |
| **Architect** | come realizzare un compito, in una disciplina alla volta (§4.2) | un compito, la parte di scena rilevante, ultimo rapporto, lezioni pertinenti | `SceneDelta` |
| **Critic** | se il risultato visivo soddisfa il compito | immagini, criteri, **non** l'intento dichiarato dall'Architect | `CritiqueReport` |
| **Dreamer** | che cosa imparare e che cosa proporre | storico, a esecuzione ferma | lezioni, skill, prompt candidati |
| **Challenger** | come mettere in difficoltà il verificatore | regole pubbliche del verificatore | scene errate che passano i controlli |

Director, Architect e Critic lavorano durante l'esecuzione. Dreamer e Challenger lavorano solo nel ciclo dream.

Il Planner della versione 1.0 è assorbito dal Director: un ruolo in più aggiungeva un passaggio senza aggiungere informazione. L'Asset Pipeline è rimandata, perché la v0.1 usa solo primitive.

### 4.2 Le discipline del game design

La squadra copre ogni parte del design, una disciplina alla volta. Ogni disciplina è una specializzazione dell'Architect: stesso modello e stesso formato di uscita, ma prompt, vista e aspetti diversi. Ogni aspetto ha un solo responsabile.

| Disciplina | Di che cosa si occupa | Aspetti misurati oggi | Chi giudica ciò che non si misura |
|---|---|---|---|
| **Concept** (Director) | idea, pilastri, tono, curva di difficoltà, durata | coerenza degli altri aspetti con il concept | Critic |
| **Livello** | percorso, spazi, deviazioni | esplorazione, ritmo, leggibilità | Critic |
| **Meccaniche** | salti, pericoli, piattaforme mobili, difficoltà | difficoltà, varietà | giocatore simulato |
| **Aspetto** | colori, luci, atmosfera, contrasto | nessuno, per ora | Critic |
| **Suono** | effetti, musica | nessuno, per ora | nessuno: serve una persona |

**Studiare il concept** è un'attività vera, non un riassunto della frase ricevuta. Il Director scrive almeno tre interpretazioni diverse, scarta quelle che chiedono meccaniche che il motore non ha, ne sceglie una e la traduce in un `GameConcept`: pochi pilastri e obiettivi numerici. Da quel momento ogni proposta si giudica rispetto al concept.

### 4.3 Quando servono più agenti

Più agenti non significa risultati migliori. In uno studio su 180 configurazioni il coordinamento ha aiutato molto nei compiti divisibili in parallelo e peggiorato quelli sequenziali. Gli errori si amplificavano di 17,2 volte con agenti indipendenti e di 4,4 con un coordinamento centrale [F1]. La correzione di una scena è in gran parte sequenziale.

Ne derivano due impegni:

- **coordinamento centrale** nel kernel, non agenti indipendenti;
- **confronto obbligatorio** con una variante a un solo agente più verificatore. Un ruolo resta solo se, a parità di token e tempo, migliora le metriche del §10.

### 4.4 Classi di decisione

| Classe | Esempi | Chi propone | Chi chiude |
|---|---|---|---|
| **Operativa** | applicare un delta, riprovare, accettare | Architect, Critic | kernel, con le regole del §4.5 |
| **Strategica** | interpretare la missione, scegliere o abbandonare un obiettivo | Director | Director, entro mandato e budget |
| **Evolutiva** | attivare una skill, cambiare un prompt, usare un adapter | Dreamer | kernel, in base ai risultati sulle prove (§7.4) |

Ogni decisione produce un record `Decision` con prove e motivazione. Per quelle strategiche sono obbligatorie anche le alternative scartate.

### 4.5 Regole per i tentativi

Il kernel applica la prima regola che corrisponde:

| Regola | Condizione | Esito |
|---|---|---|
| `R1_invalid` | delta non valido, base superata o permesso mancante | respinto, torna all'Architect con l'errore |
| `R2_cycle` | lo stato ottenuto coincide con la base o con uno già visto in questo compito | respinto, con l'indicazione di cambiare approccio |
| `R3_hard_fail` | il verificatore dà `fail` | respinto, senza chiamare il Critic |
| `Q3_regression`, `Q4_no_gain` | la versione non è migliore di quella corrente (§4.8) | respinto, senza chiamare il Critic |
| `R4_accept` | verificatore `pass`, Critic `approve` | accettato, insieme a `Q1_improved` |
| `R5_revise` | nessuna delle precedenti e restano tentativi | nuovo tentativo con i rilievi |

`R1`, `R2`, `R3`, `Q3`, `Q4` e `R5` consumano un tentativo. Il compito si chiude prima di `R5` in due casi, applicando `R6`: il verificatore dà `pass_with_unknowns` e il Critic approva, perché un altro tentativo non toglierebbe il dubbio; oppure il Critic non risponde o mancano le immagini (§4.6).

Quando i tentativi sono finiti, qualunque sia l'ultimo esito, si applica:

| Regola | Condizione | Esito |
|---|---|---|
| `R6_reservations` | esiste un candidato senza `fail` e senza rilievi `high` | accettato con riserva |
| `R7_park` | nessun candidato di questo tipo | parcheggiato |

In R6 vince il candidato con meno rilievi e, a parità, quello più vecchio.

Conseguenze volute:

- il verificatore ha diritto di veto su ogni difetto nuovo, peggiorato o che il compito doveva risolvere. I difetti ereditati non bloccano: diventano compiti (`04`, §5.1);
- il Critic può impedire l'accettazione solo con un rilievo `high`. Gli altri diventano riserve;
- l'ordine va dal controllo più economico al più caro: il Critic vede solo versioni che tutte le altre regole terrebbero;
- un compito nato da un difetto (`K1`) non deve alzare il voto: basta che lo corregga senza perdere terreno;
- ciò che è accettato con riserva entra nella scena ma non nel dataset.

**Critic consultivo.** Se in M2 il Critic risulta poco affidabile, il suo verdetto smette di contare: un `pass` del verificatore basta per `R4_accept`, un `pass_with_unknowns` porta a `R6` e i rilievi si registrano soltanto. È un'impostazione della configurazione, non una scelta degli agenti.

### 4.6 Quando un agente non risponde

Ogni chiamata a un ruolo ha un limite di tempo e al massimo due ripetizioni (*valori iniziali*: 120 secondi, 2). Vale anche per le uscite non valide. Se il ruolo continua a non rispondere:

| Ruolo | Che cosa succede |
|---|---|
| Architect | il tentativo è consumato con `R1_invalid` |
| Critic, o renderer che non consegna le immagini | il candidato è accettato con riserva (`R6_reservations`) |
| Director | il kernel prosegue con i compiti in coda |
| Dreamer, Challenger | il ciclo dream si chiude, la configurazione attiva non cambia |

### 4.7 Regole dell'esecuzione

I sistemi multi-agente falliscono spesso per errori di progettazione, disallineamento tra agenti e verifiche carenti [F2]. Le decisioni del kernel fuori dai tentativi hanno codici propri. Le soglie sono *valori iniziali*.

| Regola | Condizione | Esito |
|---|---|---|
| `K1_inherited_defect` | difetto già presente in una scena | nuovo compito |
| `K2_change_strategy` | 5 compiti parcheggiati di fila | il Director deve cambiare approccio |
| `K3_completed` | obiettivi numerici raggiunti oppure, se non ce ne sono, conclusione dichiarata dal Director | fine, `completed` |
| `K4_unreachable` | altri 5 compiti parcheggiati dopo 3 cambi di approccio inutili, oppure 3 richieste al Director senza nuovi compiti a coda vuota | fine, `unreachable` |
| `K5_budget` | tempo, compiti o disco esauriti | arresto ordinato, `budget` |
| `K6_memory` | memoria GPU condivisa in crescita | contesto ridotto, poi profilo leggero |
| `K7_stop` | la persona chiude il lavoro per sempre | arresto ordinato, `stopped` |
| `K8_resume` | lavoro in pausa, o processo interrotto | ripresa dall'ultimo evento registrato |

**Precedenza.** `K7`, poi `K3`, `K5`, `K4`, `K2`: un obiettivo raggiunto vale anche se il budget è appena finito. Si valutano tra un tentativo e l'altro; `K7` e `K5` interrompono anche il compito aperto. Il tempo del budget è quello di lavoro, pause escluse.

**Pausa.** Non è una fine e non è sonno: Ctrl+C, la chiusura del terminale o lo spegnimento ordinato lasciano il lavoro aperto, e lo stesso comando lo riprende. La chiamata in corso a un modello si abbandona e non conta come tentativo. Le garanzie sono nell'ADR-034.

Dopo ogni fine il sistema scrive il report e passa al mandato successivo, se c'è. Fa eccezione `K7_stop`, che ferma tutto.

### 4.8 Miglioramento progressivo

È la regola che attraversa tutto il progetto: **una versione nuova sostituisce la precedente solo se è migliore e non perde terreno in nessun aspetto**. Funziona come un cricchetto, che gira in un solo verso.

Ogni versione riceve una scheda con i requisiti (scena corretta, livello che si può finire) e un voto da 0 a 1 per ogni aspetto. Il kernel applica la prima regola che corrisponde:

| Regola | Condizione | Esito |
|---|---|---|
| `Q2_blocked` | un requisito non è rispettato | scartata |
| `Q3_regression` | un aspetto scende sotto il proprio massimo storico, oltre la tolleranza: 0,02, o quella scelta dal progetto (ADR-035) | scartata |
| `Q1_improved` | il voto complessivo sale oltre il rumore | diventa la versione corrente |
| `Q4_no_gain` | tutto il resto | scartata |

Il confronto è con il massimo storico e non con l'ultima versione: altrimenti tanti piccoli passi indietro, ognuno tollerabile, sommerebbero una perdita.

La stessa regola si applica a livelli diversi:

| Che cosa migliora | Quando | Come si misura |
|---|---|---|
| Un livello | durante l'esecuzione, decine o centinaia di volte | scheda di valutazione |
| La capacità di progettare livelli | tra un livello e l'altro | voto raggiunto a parità di tentativi |
| Prompt, skill, controlli | nel ciclo dream | suite `validation` e `holdout` (§7.4) |

**Limiti da tenere presenti**, già osservati nella prima prova con un progettista senza AI:

- il ciclo si blocca su massimi locali: conviene partire da più punti diversi e tenere il migliore;
- il voto trovato dal ciclo è ottimistico, perché premia anche i colpi di fortuna: quello finale va rimisurato con prove nuove;
- un voto alto dice che il livello rispetta il concept, non che diverte.

### 4.9 Perché non si vota

I ruoli condividono lo stesso modello, quindi tendono a sbagliare insieme. Gli studi sui gruppi omogenei mostrano errori correlati e conformismo: discutere sposta la decisione senza aggiungere prove indipendenti [F8]. Aggiungiamo quindi **prove diverse** (misure, viste, simulazione) invece di altri pareri.

Se servirà un secondo parere, dovrà venire da un modello di un'altra famiglia, usato a blocchi per non cambiare modello a ogni passo (§6.3).

---

## 5. Engine

### 5.1 Responsabilità

- caricare e validare scene;
- applicare delta atomici su una copia;
- eseguire le funzioni geometriche;
- verificare vincoli e produrre il `VerificationReport`;
- renderizzare gli snapshot;
- funzionare da riga di comando, senza agenti.

I formati sono in `04_contratti_dati.md`.

### 5.2 Verificatore prima del critic visivo

È la modifica più importante rispetto alla versione 1.0, dove l'approvazione spettava al solo critic visivo.

- Oggetti sospesi e compenetrati si misurano con precisione dalla geometria, senza alcun modello. La scala si misura rispetto a un catalogo di classi.
- Un valutatore simbolico di arredamenti si è rivelato più vicino al giudizio umano dei valutatori basati su VLM, il cui accordo con le persone scendeva al 47% nelle scene complesse [F6].
- In SAGE il solo critic fisico ha portato la stabilità dall'80,3% al 99,6%, il solo critic visivo all'84,1%. Insieme davano il risultato migliore, anche sul piano estetico [F5].

I due sono complementari: il verificatore garantisce la correttezza, il Critic valuta luce, occlusioni, composizione e aderenza alla richiesta. Esistono anche risultati più favorevoli ai VLM, con un accordo intorno all'87% su un altro benchmark [F7]. L'affidabilità del nostro Critic andrà quindi misurata, non presunta.

### 5.3 Funzioni geometriche

I calcoli spaziali non spettano al modello. Le prime due funzioni arrivano subito:

1. `place_on_surface(entity, surface)`, in M0
2. `resolve_penetration(entity_a, entity_b)`, in M1

Seguono `align_to_grid`, `fit_inside`, `look_at`, `distribute_along`. Sono deterministiche e si espandono in operazioni semplici del contratto, che le chiama ancora `call_skill` (ADR-045).

### 5.4 Simulazione di gioco e giocatore simulato

Il gioco avanza a passi fissi, 60 al secondo. **Lo stesso codice** gira nel browser, nei test e nel giocatore simulato, quindi ciò che si dimostra in prova vale per chi gioca.

Le regole di un livello sono dati: partenza, traguardo, pericoli, oggetti da raccogliere, piattaforme mobili. Il formato è in `04`, §10.

Il giocatore simulato non usa AI e risponde a tre domande:

1. **Il livello si può finire?** Esplora le superfici raggiungibili e produce una registrazione di comandi. Se rigiocata arriva al traguardo, la prova è valida; se manca, si sente un secondo giocatore (sotto); se nemmeno lui arriva, il livello è bloccato e il rapporto dice fin dove si arriva.
2. **Ci si può bloccare?** Da ogni superficie fissa che si può raggiungere deve esistere una strada per il traguardo. Dove manca c'è un **vicolo cieco**: chi ci finisce riparte sempre da lì e non può più vincere. Il livello è bloccato e il rapporto dice dove. È l'idea delle vie d'uscita di Cymatica [F24]: dimostrare che *una* strada esiste non basta.
3. **Quanto è difficile ogni passaggio?** Lo ripete decine di volte con errori di tempo, mira e spinta, e conta i successi.

Gli errori simulati sono una stima: vanno confrontati con le partite di persone vere prima di fidarsi dei valori assoluti (§5.8).

**Tempo di reazione.** Cymatica misura quanti secondi restano fra il momento in cui un pericolo si annuncia e l'ultima via d'uscita, e propone di legare la difficoltà a quel numero [F24]. Qui i pericoli sono fermi e la misura non direbbe nulla. Diventa obbligatoria con la prima meccanica in cui un pericolo si muove o compare.

**Un secondo giocatore, con limiti umani** (ADR-044). Non prova tecniche: vede in ritardo, immagina poco avanti, sceglie e sbaglia un po', come chi gioca. È lo stesso per ogni gioco: ogni progetto gli dice che cosa si vede, quali mosse esistono e quanto si è contenti di dove si arriva. Serve a dire dove e quanto si sbaglia, e a dare un secondo parere quando il primo dice che un livello non si può finire.

### 5.5 Implementazione web

| Componente | Scelta | Motivo |
|---|---|---|
| Linguaggio | TypeScript su Node.js | uno solo per engine e kernel |
| Rendering | Three.js nel Chrome o Edge del computer, senza finestra, con Playwright | sviluppo rapido, si ispeziona facilmente, nessun browser da scaricare |
| Collisioni e simulazione | Rapier, build WASM deterministica | stesso risultato su macchine diverse, e in Rust esiste la stessa libreria [F16] |
| Persistenza | SQLite, dal modulo incluso in Node | locale, transazionale, nessuna dipendenza in più |

Usare Rapier fin dall'inizio riduce ciò che andrebbe riscritto in un eventuale motore nativo. Attenzione: il determinismo tra piattaforme richiede il pacchetto `-deterministic`, non quello standard [F16].

**Snapshot.** Il kernel fotografa solo le versioni che arrivano al Critic, cioè quelle che tutte le altre regole terrebbero, e salva le immagini prima di interpellarlo. Se il browser cade o non risponde viene riavviato una volta; se fallisce ancora, si applica il §4.6. Si riavvia comunque ogni 500 snapshot (*valore iniziale*). Il formato è in `04`, §4.

### 5.6 Implementazione nativa

Rust con `wgpu` resta la scelta indicata, ma **non è più una tappa obbligata**. Il ciclo è dominato, con ogni probabilità, dall'inferenza, e un renderer più veloce non lo accorcerebbe. Si procede solo se le misure lo giustificano, con le soglie dell'ADR-003.

La versione 1.0 citava `wgpu-native`: è la libreria con interfaccia C. In un progetto Rust si usa direttamente `wgpu`.

### 5.7 Meccaniche e scripting

Le meccaniche sono un insieme chiuso, scritto nel motore: oggi corsa, salto, pericoli, raccolta e piattaforme mobili. Gli agenti le combinano, non ne scrivono di nuove. Lo scripting libero in Lua o WASM resta fuori perimetro: un comportamento arbitrario non si potrebbe verificare. Se servirà, richiederà un ADR.

---

### 5.8 Prove con persone

I voti dicono se un livello rispetta il concept, non se diverte. A quello rispondono solo le partite di persone vere, e solo se le regole sono scritte **prima** di giocare. Il metodo viene da Cymatica [F24]:

- alcuni livelli sono riservati alla prova: nessuno li usa per mettere a punto il progettista, il giocatore simulato o i voti;
- domande e soglie si fissano prima e non cambiano dopo aver visto i risultati;
- ogni partita è una registrazione che si rigioca identica, quindi si può controllare che cosa è successo davvero;
- «non so» è una risposta ammessa, ma non conta come un sì.

La pagina salva le partite nel proprio archivio, se ne ha uno, e lo dice prima di cominciare; altrimenti restano sul dispositivo di chi gioca. Il protocollo è in `08_protocollo_prove.md`.

---

## 6. Modelli e memoria GPU

### 6.1 Profili

I nomi dei modelli invecchiano in fretta, quindi il sistema dipende da **profili con requisiti**. Un modello è ammesso se accetta immagini, produce JSON vincolato a uno schema, rientra nel budget e supera la suite di validazione.

| Profilo | Uso | Candidato a dicembre 2026 | Note |
|---|---|---|---|
| `local_main` | tutti i ruoli | Gemma 4 12B, 4 bit (QAT Q4_0) | 8.105 MiB in tutto, 37 token al secondo su una RTX 3060 da 12 GB, senza immagini [F23] |
| `local_alt` | secondo parere di un'altra famiglia | Qwen 3.5 9B, 4 bit | file di circa 6,6 GB [F22] |
| `local_light` | ripiego se manca memoria | Gemma 4 E4B, **Q6_K** | 4.417 MiB sulla stessa scheda [F23]. Non usare la QAT Q4_0 |
| `mock` | sviluppo e test | nessun modello | risposte programmate, senza GPU |

La scelta finale spetta al confronto in M2 sui nostri compiti, non alle classifiche online.

Le misure vengono da Aura, un altro progetto dello stesso autore, che usa già questi modelli in un gioco [F23]. Tre indicazioni valgono anche qui:

- **E4B a 4 bit QAT è scartata:** sbagliava i tag richiesti in 41 risposte su 72 e inventava parole. La Q6_K non ha fatto nessuno dei due errori.
- **Un modello per più ruoli regge il confronto con uno specializzato:** su 239 messaggi da classificare, Gemma 12B ne ha azzeccati 222, un modello da 3B dedicato 197. Le etichette sono di sessioni Claude, non di persone.
- **JSON vincolato:** 358 uscite valide su 358, con tutte le configurazioni provate.

### 6.2 Budget VRAM

*Valori iniziali*, da sostituire con le misure di M0 e M2:

| Voce | Budget |
|---|---:|
| Windows e desktop | 1,2 GB |
| Modello, contesto a 16k e visione | 8,5 GB |
| Renderer | 0,8 GB |
| Margine | 1,5 GB |
| **Totale** | **12,0 GB** |

**La prima voce suppone un desktop quasi vuoto.** Il computer però è quello che la persona usa (ADR-043): un browser con molte schede o un gioco ne chiedono molta di più. Quindi il profilo del modello si sceglie da quanta memoria è libera davvero, scende quando manca e **risale quando torna**; quando lo studio lascia il computer, il modello si scarica.

La voce del modello è plausibile ma non dimostrata: Aura misura 8.105 MiB, circa 8,5 GB, con un contesto più lungo del nostro (24k) ma senza immagini [F23].

Regole:

- un solo modello caricato alla volta, **in un solo processo**: due processi sullo stesso file non condividono la memoria, e il secondo costa altri 3 GB [F23];
- rendering e inferenza non lavorano mai insieme: il kernel assegna la GPU a turno;
- la memoria condivisa usata dai nostri processi non deve crescere rispetto alla misura a riposo.

### 6.3 Inferenza

Il modello gira in un server locale, inizialmente `llama.cpp`, che supporta immagini e uscite vincolate a uno schema JSON [F17].

- **Avvio:** si riprende da Aura la configurazione già collaudata su Windows [F23]. Versione di `llama.cpp` e librerie CUDA fissate con SHA-256, ragionamento disattivato, contesto condiviso fra le richieste, GPU riconosciuta interrogando il programma: se non risponde, il sistema si considera senza GPU e lo dice.
- **Uscite sempre vincolate** allo schema del ruolo. Il vincolo garantisce la forma, non la correttezza.
- **Un'uscita non conferma se stessa.** In Aura il modello sceglie una categoria e poi scrive un punteggio di rischio: il punteggio ripete l'errore della categoria [F23]. Quindi il kernel non usa mai un campo del Critic per avvalorarne un altro.
- **Prefisso comune:** i prompt iniziano con la stessa parte fissa, per riutilizzare la cache.
- **Lavoro a blocchi:** se si usano due modelli, si raccolgono più richieste per l'uno prima di caricare l'altro.
- **Da verificare in M2:** sono stati segnalati problemi nel salvataggio della cache con modelli visivi e un consumo anomalo di RAM con Gemma 4 [F17]. Potrebbero essere già risolti.

### 6.4 Misurare la VRAM su Windows

`nvidia-smi` non riporta la memoria per processo con il driver WDDM, perché la gestisce il sistema operativo [F18]. Lo strumento di misura userà quindi:

- il totale della GPU da `nvidia-smi`, letto prima, durante e dopo ogni fase;
- i contatori di Windows per la memoria condivisa, sapendo che quelli per processo sono stati imprecisi su alcune versioni [F18].

---

## 7. Il ciclo dream

### 7.1 Il giorno e la notte

La definizione è del responsabile del progetto, e l'analogia con il sogno è voluta e sostanziale:

> Di "giorno" crea. Di "notte" sogna quello che ha creato, ne analizza i difetti, valuta nuove soluzioni e impara, acquisendo nuova conoscenza che applicherà nel "giorno" seguente.

**È un'analogia, non un orario.** Il computer di notte è spento: giorno e notte, veglia e sonno sono due modi di lavorare che si alternano nelle ore in cui è acceso, anche più volte nella stessa sessione.

Il **giorno** è una missione: esecuzioni di tipo `mission`. La **notte** è un'esecuzione di tipo `dream`. Più semplicemente: **il giorno è lo sviluppo, la notte è l'apprendimento**.

Il passaggio non dipende dall'orologio né da quanto si è lavorato. Ogni progetto ha un piano a fasi (`plan.json`), e di ogni fase dice quando è finita e che cosa si vuole imparare. Ci si ferma a imparare a fine fase, quando ci si blocca, quando ci sono molte scoperte da capire, o quando lo chiede la persona. Le regole complete sono nell'ADR-043. Su una sola GPU la separazione è anche pratica: mentre si impara il modello non serve a nessun altro.

Tutto questo può succedere mentre la persona usa il computer: lo studio cede il passo agli altri programmi, oppure si ferma quando il computer serve e riprende da solo, secondo le preferenze.

Come nel sonno, sognare non è solo ricordare (ADR-025):

| Modo di sognare | Che cosa fa | A che cosa serve |
|---|---|---|
| Rivivere | rigioca dalla ricetta le partite del giorno, a cominciare dalle sorprese | trovare il difetto e la sua causa |
| Variare | cambia una cosa alla volta e rimisura | capire **perché** è andata così |
| Immaginare | prova soluzioni e situazioni mai incontrate, anche strane | non imparare a memoria soltanto la giornata |

> Il sogno propone, il risveglio verifica.

Ciò che nasce di notte è un'ipotesi. Diventa conoscenza solo se il motore e le suite la confermano (§7.4). La nuova conoscenza sta nella memoria, nelle skill, nei controlli e nei prompt: i pesi del modello cambiano solo con M5.

L'idea di un consolidamento offline della memoria degli agenti è oggi una linea di ricerca attiva, con primi prodotti [F13].

### 7.2 Fasi

Il ciclo dream è un'esecuzione a sé, con un proprio budget nel mandato e un tetto agli usi di `holdout`.

1. **Raccolta:** le sorprese del giorno (ADR-023), i compiti parcheggiati o accettati con riserva e i casi con più tentativi.
2. **Diagnosi:** il Dreamer rivive le partite, le varia e raggruppa gli errori per causa.
3. **Proposta:** immagina soluzioni nuove e ne ricava una lezione, una skill, un controllo o un prompt candidato.
4. **Prova:** il candidato gira sulla suite di validazione, contro la configurazione attuale.
5. **Verifica riservata:** se migliora, gira sulla suite `holdout`.
6. **Promozione o scarto:** decide il kernel. La versione precedente resta disponibile per il ritorno indietro.

### 7.3 Che cosa può imparare

In ordine di costo crescente. Il metodo si sceglie con una gara, in base a che cosa si impara (ADR-027); a parità vince il più semplice.

| Livello | Che cosa cambia | Costo | Da quando |
|---|---|---|---|
| 1. Lezioni | brevi indicazioni recuperate per compiti simili | minimo | M4 |
| 2. Ricette | sequenze riutilizzabili di operazioni del contratto, senza codice libero | basso | M4 |
| 2b. Skill | testi che insegnano un modo di lavorare, al massimo tre per ruolo (ADR-045) | basso | M2 a mano, M4 affinate |
| 3. Controlli | nuove regole dichiarative che rendono la verifica più severa | basso | M4 |
| 4. Prompt | versioni migliorate dei prompt di ruolo | medio | M4 |
| 5. Adapter LoRA | pesi aggiuntivi del modello | alto | M5, opzionale |

I prompt vengono prima del training per una ragione pratica: un metodo di evoluzione riflessiva dei prompt ha superato l'apprendimento per rinforzo in media del 6% su sei compiti, con un numero di prove fino a 35 volte minore [F12]. Su una sola GPU la differenza conta.

### 7.4 Suite e criterio di promozione

| Suite | Chi la vede | Uso |
|---|---|---|
| `train` | agenti | materiale di studio |
| `validation` | agenti, solo risultati aggregati | confronto tra candidati |
| `holdout` | solo il kernel | conferma finale |

L'inferenza non è ripetibile alla perfezione, quindi un confronto singolo può ingannare. Ogni confronto ripete configurazione attuale e candidato da almeno 20 partenze, le stesse per entrambi, e chiama **soglia di rumore** due volte l'errore della differenza tra le medie (*valore iniziale*). Questa soglia si stringe quando le prove aumentano; quella di prima, due deviazioni standard di una partenza, non lo faceva, e una lezione buona non sarebbe mai passata (ADR-032). Un guadagno sotto 0,02 è «non visibile», non «assente».

**`P1_promote`**, per lezioni, skill, prompt e adapter, se insieme:

- su `validation` la metrica migliora oltre la soglia di rumore;
- su `holdout` non peggiora oltre la soglia di rumore;
- nessun caso della suite deterministica del verificatore cambia esito.

**`P2_promote_check`**, per i controlli dichiarativi. Un controllo più severo di solito abbassa i successi, quindi il criterio è diverso:

- intercetta almeno un caso errato noto che prima passava;
- non dà nessun falso allarme sulle scene corrette, comprese quelle riservate.

**`P3_reject`** in tutti gli altri casi.

Un nuovo controllo non annulla le scene già approvate: i difetti che vi trova sono ereditati e diventano compiti.

`holdout` sta in una cartella accessibile solo all'account con cui gira il kernel. Agli agenti torna solo l'esito. Ogni uso è registrato, perché interrogarla troppo spesso la consumerebbe. La suite va rinnovata periodicamente.

### 7.5 Autodiagnosi

Il metodo controlla i propri strumenti mentre li usa (ADR-033). `npm run method` dice di quali fidarsi oggi, con quante prove, e che cosa conviene fare adesso. `npm run race` fa correre una regola attuale contro una sfidante, dalle stesse partenze, e si ferma quando il verdetto è chiaro. La gara si può dividere su tante macchine: contano i semi, in fila, non chi finisce prima (ADR-037).

Due asticelle diverse: **20 a 1** per credere a chi giudica, **5 a 1** per girare una manopola che si può rimettere com'era. Il metodo non sa che cosa si costruisce: ogni progetto dichiara i propri strumenti in `method.json` e le **proprie regole** in `rules.json`, cioè vincoli, guide e manopole, ognuna con la sua origine e con ciò che la smentirebbe (ADR-035). Come nascono e quante possono essere lo dice lo standard in `10_regole_di_progetto.md` (ADR-036).

L'autodiagnosi può girare le manopole, **non può toccare l'esame**: risposte banali, asticelle, casi noti e suite riservate cambiano solo con una decisione scritta.

### 7.6 Il Challenger

Il Challenger cerca scene sbagliate che il verificatore accetta. Alternare chi attacca e chi corregge un verificatore ha portato il tasso di successo degli attacchi dal 62% a zero su un insieme di prova separato, in un benchmark di codice [F11].

Serve sapere con certezza che una scena è sbagliata, senza affidarsi al parere dello stesso modello. Per questo il Challenger parte da scene corrette e sceglie quali errori inserire da un elenco di alterazioni programmate: l'esito atteso è noto in partenza.

Le falle trovate diventano casi di test e, se si può, controlli dichiarativi. Le correzioni al codice del verificatore restano a chi sviluppa il progetto.

### 7.7 Igiene della memoria

- Una lezione nasce solo da tentativi verificati e conserva i riferimenti alla loro origine.
- Appena nata è un'ipotesi: si usa dopo una conferma su un altro livello o un'altra partita (ADR-032).
- Per ogni tentativo si registra quali elementi sono stati usati. Quelli che non aiutano vengono ritirati.
- La memoria ha un tetto di dimensione: consolidare significa anche dimenticare.

---

## 8. Protocolli

| Tratto | Tecnologia | Note |
|---|---|---|
| Kernel e engine | chiamate dirette, immagini su disco | niente HTTP, niente MCP |
| Kernel e modello | HTTP su loopback | ammesso: una chiamata dura secondi, il trasporto è irrilevante |
| Strumenti esterni | MCP, dalla milestone M7 | facoltativo, si può spegnere |
| Agenti esterni | A2A, dalla milestone M7 | facoltativo, si può spegnere |

**Real-time.** Si chiama "percorso real-time" solo il ciclo di rendering e simulazione dentro l'engine. Il ciclo degli agenti procede a passi di secondi e non è real-time. Questa definizione elimina la contraddizione tra la specifica 1.0 e `AGENTS.md` sull'uso di HTTP.

**Versioni.** MCP va adottato dalla revisione 2026-07-28, che ha eliminato sessioni e handshake iniziale: una progettazione basata sulla 2025-06-18 nascerebbe superata [F19]. A2A ha raggiunto la 1.0 stabile nel 2026 [F20].

---

## 9. Sicurezza

Per un sistema senza supervisione la sicurezza è un requisito funzionale.

1. **Nessuna azione libera.** Gli agenti non hanno shell, rete o file: possono solo consegnare proposte.
2. **Permessi per ruolo**, controllati dal kernel e non dal prompt.
3. **Tutto è reversibile.** Lo stato approvato non viene mai sovrascritto.
4. **Dati e istruzioni separati.** Testi dentro scene, asset o metadati non sono istruzioni. La regola diventa critica quando si collegheranno fonti esterne.
5. **Isolamento.** Kernel e agenti usano processi distinti e account con permessi diversi.
6. **Registro solo in aggiunta.** Nessun ruolo può modificare o cancellare eventi.
7. **Stop immediato** dalla persona, che lascia uno stato coerente.

---

## 10. Metriche

*Obiettivi iniziali* per considerare riuscita M3:

| Metrica | Come si misura | Obiettivo |
|---|---|---:|
| Interventi umani | conteggio durante l'esecuzione | 0 |
| Livelli che si possono finire | registrazione rigiocata fino al traguardo | 100% di quelli consegnati |
| Vicoli ciechi | superfici raggiungibili senza strada per il traguardo | 0 nei livelli consegnati |
| Miglioramento | voto finale rimisurato, rispetto alla prima versione | sempre maggiore |
| Squadra contro progettista senza AI | voto a parità di tentativi | misurato e pubblicato |
| Durata senza supervisione | lavoro totale, anche in più sessioni e con il computer spento in mezzo | 8 ore |
| Compiti accettati | senza riserva, sulla lista fissa di compiti | almeno 70% |
| Accettazioni sbagliate | 100 tentativi accettati, scelti a caso e rivisti da una persona dopo l'esecuzione | al massimo 5 |
| Precisione del verificatore | casi sintetici di verifica, diversi da quelli usati per calibrare | 100% |
| Accordo del Critic | rispetto a un set etichettato a mano | da misurare in M2 |
| Delta applicabili al primo tentativo | superano schema, riferimenti e limiti | almeno 80% |
| Squadra contro agente singolo | lista fissa, a parità di budget | misurato e pubblicato |
| Picco VRAM | totale GPU | al massimo 10,5 GB |
| Ripetibilità | stato finale identico rigiocando il registro | 100% |

**Perché una lista fissa.** Nelle missioni libere è il Director a scrivere compiti e criteri, e potrebbe sceglierli facili. La lista fissa, trenta compiti in tre gruppi ([`11`](11_compiti_m2.md)), rende i numeri confrontabili.

**Che cosa dice il campione.** Con 5 errori su 100 il tasso reale può arrivare a circa l'11% (intervallo al 95%). È un controllo utile, non una garanzia.

La revisione a campione non è un'approvazione: serve a scoprire se il sistema si sta ingannando.

Per il ciclo dream, da M4, la metrica è il miglioramento su `holdout` tra un ciclo e il successivo.

**Ripetibilità, in dettaglio.** Rigiocare il registro dà sempre lo stesso risultato, perché i delta sono salvati. Rieseguire da zero con lo stesso seed può invece dare scelte diverse: l'inferenza su GPU non è garantita identica.

---

## 11. Questioni aperte

| Domanda | Quando si risponde |
|---|---|
| Quale modello locale è davvero migliore sui nostri compiti? | M2 |
| Il Critic è abbastanza affidabile, e con quali viste? | M2 |
| Più ruoli battono un solo agente? | M3 |
| Chromium headless usa la GPU in modo stabile sulla workstation? | M1 |
| I voti misurati corrispondono al divertimento di chi gioca? | M2, con partite vere |
| Conviene un renderer nativo? | dopo M3, con i dati |
| Gli agenti potranno un giorno modificare anche il codice dell'engine? | non prima di M4, con un ADR dedicato |
