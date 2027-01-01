# AGENTS.md

Regole per chi sviluppa questo repository, persone o agenti di programmazione. Gli agenti *interni* a DreamForge sono descritti nella specifica.

## Missione

DreamForge è uno studio di agenti AI che, da una frase, progetta da solo un livello 3D giocabile e lo migliora un passo alla volta. Lavora entro un mandato, su una singola workstation Windows con 12 GB di VRAM, 64 GB di RAM e SSD NVMe.

Il vincolo hardware non è temporaneo: è parte del problema progettuale.

## Prima di iniziare

1. Leggi `docs/02_roadmap_implementazione_agent_native_graphics_engine.md` e individua la milestone corrente.
2. Leggi `docs/04_contratti_dati.md` se tocchi dati scambiati tra moduli.
3. Controlla `docs/03_adr_decisioni_architetturali.md` prima di cambiare una scelta.

**Milestone corrente: M2.** M0, M1a e M1b sono concluse, tranne due misure di VRAM da fare sulla workstation: a riposo (`docs/06_risultati_m0.md`) e con il renderer (`docs/09_risultati_m1b.md`).

## Comandi

- `npm test`: tutti i test. `npm run typecheck`: controllo dei tipi.
- `npm run dreamforge -- verify <scena>`: esamina una scena.
- `npm run knowledge -- "domanda"`: cerca nelle decisioni, ricerche e lezioni di tutti i progetti. **Da fare prima di proporre una scelta nuova.**
- `npm run dreamforge -- snapshot <scena o livello> --out <cartella>`: disegna le viste. Serve Chrome o Edge, o un eseguibile in `DREAMFORGE_BROWSER`.
- `npm run snapshot:endurance -- <quanti>`: disegna molti snapshot di fila, per misurare tempi e memoria.
- `npm run conformance:random -- <seme> <stanze>`: prova il verificatore su stanze casuali.
- `npm run conformance:dead-ends -- <seme> <livelli>`: prova il controllo dei vicoli ciechi su livelli casuali.
- `npm run conformance:separate -- <seme> <scene>`: prova `resolve_penetration` contro una ricerca a forza bruta.
- `npm run conformance:generate`: rigenera il set sintetico.
- `npm run vram -- --label <nome>`: misura la VRAM su Windows.
- `npm run design -- --concept <file> --out <cartella>`: progetta e migliora un livello.
- `npm run studio -- --concept <file> --mandate <file> --out <cartella>`: avvia o riprende lo studio completo. Con `--replay` ripete il registro, con `--no-images` lavora senza browser.
- `npm run plancia [-- --lan] [--no-images]`: quadro generale, pausa e ripresa, apprendimento, preferenze sul carico, materiale, indicazioni (ADR-041, ADR-043). Le fasi di un progetto stanno nel suo `plan.json`, ciò che si è imparato in `runs/<progetto>/lezioni.jsonl`. `--snapshot <cartella>` ne salva una copia da guardare. Le indicazioni della persona sono in `runs/<progetto>/indicazioni.jsonl`: **da leggere prima di cominciare**.
- `npm run method [-- <progetto>] [--collect [archivio]]`: di quali strumenti ci si può fidare oggi, e che cosa conviene fare. I progetti sono in `method.projects.json`. **Da guardare prima di giustificare una modifica con un voto.**
- `npm run race -- <progetto> [--starts 4] [--jobs 2]`: modo attuale contro sfidante (`method.json` del progetto); si interrompe e riprende. Con `--plan`, `--only` e `--collect` si divide su tante macchine; su GitHub lo fa `gara.yml`, a mano o con un push su `gara/<nome>` (ADR-037).
- `npm run rules -- <progetto>`: le regole del progetto rispettano lo standard? `--new <cartella> <nome>` ne comincia uno.
- `npm run skills [-- --accept <nome>]`: le skill sono in regola e non sono cambiate di nascosto? Le schede stanno in `skills.json`, i testi in `skills/` (ADR-045). Oggi ce n'è una, per i modelli piccoli: a chi sviluppa con un modello capace bastano questo file e `docs/10` (ricerca 008). **Prima di scriverne una, fai fare il compito senza:** se riesce già, non serve; se sbaglia, scrivila su quegli errori e giudicala su un compito nuovo.
- `npm run tasks -- run <train|validation> [--solver regole] [--seeds 5]`: i compiti fissi con cui si confrontano modelli, prompt e skill (`docs/11`). **L'esame finale non si apre:** si usa solo con `exam`, che dà i totali e lascia traccia.
- `npm run plays -- <livello> <partita>...`: rigioca le partite di persone, da file singoli o dall'archivio della pagina, e dice dove cadono.
- `npm run autoplay -- <cartella del gioco> [--profile gioco] [--plays 40]`: fa giocare da solo il giocatore con limiti umani e dice quanto ci mette, quanto cade e dove (ADR-044). Si tara sulle partite di persone, in `player.json`.
- `npm run film -- <livello o versions.json> --out <cartella>`: filma una partita e ne ricava fotogrammi e audio per chi deve giudicarla. Con `--video` salva anche il filmato, con `--play <partita>` filma quella di una persona.
- `npm run build:game -- <cartella del gioco>`: controlla il gioco e ne costruisce la pagina.

Il codice TypeScript gira direttamente con Node, senza compilazione. Identificatori in inglese, commenti e messaggi in italiano.

## Regole assolute

- `engine-core` non importa nulla da `agent-runtime` e funziona senza AI.
- Solo il kernel modifica lo stato. Gli agenti interni consegnano proposte.
- Nessuno stato del sistema attende una persona. Ciò che non si risolve viene parcheggiato.
- Gli agenti interni non hanno accesso a kernel, verificatore, suite `holdout`, mandato, budget, rete, shell o file fuori dall'area di lavoro.
- Il verificatore geometrico ha diritto di veto sui difetti nuovi, peggiorati o da risolvere. Il critic visivo non giudica la geometria.
- Un livello è valido solo se esiste una registrazione che lo completa e nessun vicolo cieco.
- I semi in `benchmarks/human_trial.json` sono riservati: non si usano e non si guardano finché la prova è chiusa.
- Una versione nuova sostituisce la precedente solo secondo le regole `Q1`-`Q4` (specifica, §4.8).
- **Ciò che si impara su un progetto si scrive nel suo `rules.json`**, con origine e smentita, non nel codice comune. Lo standard è in `docs/10_regole_di_progetto.md`: al massimo cinque per ruolo. Diventa generale solo dopo aver aiutato un secondo progetto.
- Non assumere GPU cloud, cluster, più di 12 GB di VRAM o servizi remoti obbligatori.
- Non introdurre dipendenze pesanti senza motivazione scritta.

## Protocolli

- "Percorso real-time" significa rendering e simulazione dentro l'engine: lì niente HTTP, MCP o A2A.
- Kernel ed engine comunicano con chiamate dirette o stdio JSON-RPC.
- Kernel e server del modello possono usare HTTP su loopback.

## Cartelle

- `contracts/`: schemi, esempi, catalogo delle classi, suite di conformità.
- `engine-core/`: scena, delta, funzioni geometriche, verificatore, renderer.
- `agent-runtime/`: kernel, ruoli, inferenza, ciclo dream.
- `examples/`: scene minime riproducibili.
- `benchmarks/`: suite `train` e `validation`, misure. La suite `holdout` sta fuori dal repository.
- `skills/`: come si fanno le cose che un modello piccolo sbaglia. Li leggerà il kernel, da M2.
- `method/`: il metodo: scommesse, gare, regole, skill. **Non deve conoscere nessun mestiere**, e una prova lo controlla.
- `adapters/`: traducono un mestiere per il metodo. `levels/` è quello dei livelli di gioco.
- `tools/`: misura VRAM, validatore, report.
- `docs/`: specifica, roadmap, ADR, contratti, fonti, ricerche, lezioni.
- `knowledge/`: ricerca nei documenti di DreamForge, Cymatica e Aura, con porta MCP.

## Regole per engine-core

- API deterministiche e testabili.
- Ogni snapshot è riproducibile da stato della scena, seed e camera.
- Browser e compilatore si caricano solo da `@dreamforge/engine-web/render`: il resto dell'engine non ne ha bisogno.
- Stessa scena, stesso hash, su Windows e Linux.
- Ogni funzione grafica ha almeno un test o un esempio minimo.
- Un controllo non applicabile restituisce `not_applicable`, mai `pass`.
- La simulazione di gioco usa lo stesso codice nel browser, nei test e nel giocatore simulato. Niente moduli di Node né funzioni trigonometriche in `src/game/simulation.ts`.
- Una modifica alle regole di gioco che cambia l'esito di una partita aumenta `RULES_VERSION`.
- `app/` disegna ciò che la simulazione decide e non contiene regole di gioco.

## Regole per agent-runtime

- Ogni ruolo produce JSON vincolato al proprio schema, con motivazioni brevi. Niente chain-of-thought salvata.
- Ogni correzione usa ID di entità stabili.
- Ogni decisione lascia un record con prove e motivo.
- I permessi si applicano nel kernel, non nel prompt.
- Lo stato si ricava solo dagli eventi. Le scelte stanno in funzioni pure (`kernel/rules.ts`, `kernel/policy.ts`), così la ripetizione può rifarle.
- I ruoli non ricordano nulla tra una chiamata e l'altra: tutto ciò che serve sta nella richiesta.
- Ogni ruolo ha una versione `mock`, così i test girano senza GPU.
- Un ruolo nuovo va giustificato con un confronto contro la variante a un solo agente.

## Prima di considerare finita una modifica

- test unitari del modulo, scritti prima del codice;
- stanze casuali senza errori, se tocca geometria o verificatore;
- livelli casuali senza errori, se tocca simulazione o giocatore simulato;
- suite di conformità, se tocca l'engine;
- scena di esempio riproducibile, se tocca il rendering;
- una partita filmata e riguardata, se tocca ciò che si vede o si sente nel gioco (ADR-022);
- misura di VRAM e RAM, se tocca rendering, inferenza o snapshot;
- ripetizione di un registro esistente con stato finale identico, se tocca kernel o delta;
- documenti aggiornati, se cambia un contratto o una decisione.

## Memoria GPU

- Picco totale: 10,5 GB. Renderer: 0,8 GB.
- Un solo modello caricato alla volta. Rendering e inferenza a turno.
- Nessuna crescita della memoria GPU condivisa rispetto alla misura a riposo.

## Generatore e prodotti

Questo repository contiene il generatore. **I giochi non si versionano qui**: ognuno ha il proprio repository, accanto a questo (ADR-030). Due eccezioni in `examples/`: il prototipo `tetti-al-tramonto`, su cui si misura tutto, e `demo_game`, minuscolo, per i test. Il motore non deve conoscere nessuno dei due.

## Non ancora

- LoRA o QLoRA sul modello principale: solo in M5, alle condizioni della roadmap. Per i giudizi ristretti è un concorrente come gli altri da M4 (ADR-027).
- Engine nativo: solo se scatta una soglia dell'ADR-003.
- MCP e A2A dentro lo studio: solo in M7. Per chi sviluppa ci sono già i documenti (`studio`).
- Zero-copy GPU, editor visuale, plugin marketplace, asset fotorealistici: fuori perimetro.

## Stile

- Modifiche piccole e verificabili.
- Un ADR per ogni decisione architetturale.
- Codice semplice, misurabile e facile da ispezionare.
- Documenta limiti e compromessi, non solo soluzioni.
- I numeri non misurati vanno indicati come *valore iniziale*.
