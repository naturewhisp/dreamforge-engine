# AGENTS.md

Regole per chi sviluppa questo repository, persone o agenti di programmazione. Gli agenti *interni* a DreamForge sono descritti nella specifica.

## Missione

DreamForge è un motore 3D in cui una squadra di agenti AI prende da sola tutte le decisioni, entro un mandato, su una singola workstation Windows con 12 GB di VRAM, 64 GB di RAM e SSD NVMe.

Il vincolo hardware non è temporaneo: è parte del problema progettuale.

## Prima di iniziare

1. Leggi `docs/02_roadmap_implementazione_agent_native_graphics_engine.md` e individua la milestone corrente.
2. Leggi `docs/04_contratti_dati.md` se tocchi dati scambiati tra moduli.
3. Controlla `docs/03_adr_decisioni_architetturali.md` prima di cambiare una scelta.

**Milestone corrente: M0**, sviluppo completato. Restano le verifiche su Windows elencate in `docs/06_risultati_m0.md`, poi si passa a M1.

## Comandi

- `npm test`: tutti i test. `npm run typecheck`: controllo dei tipi.
- `npm run dreamforge -- verify <scena>`: esamina una scena.
- `npm run conformance:random -- <seme> <stanze>`: prova il verificatore su stanze casuali.
- `npm run conformance:generate`: rigenera il set sintetico.
- `npm run vram -- --label <nome>`: misura la VRAM su Windows.

Il codice TypeScript gira direttamente con Node, senza compilazione. Identificatori in inglese, commenti e messaggi in italiano.

## Regole assolute

- `engine-core` non importa nulla da `agent-runtime` e funziona senza AI.
- Solo il kernel modifica lo stato. Gli agenti interni consegnano proposte.
- Nessuno stato del sistema attende una persona. Ciò che non si risolve viene parcheggiato.
- Gli agenti interni non hanno accesso a kernel, verificatore, suite `holdout`, mandato, budget, rete, shell o file fuori dall'area di lavoro.
- Il verificatore geometrico ha diritto di veto sui difetti nuovi, peggiorati o da risolvere. Il critic visivo non giudica la geometria.
- Non assumere GPU cloud, cluster, più di 12 GB di VRAM o servizi remoti obbligatori.
- Non introdurre dipendenze pesanti senza motivazione scritta.

## Protocolli

- "Percorso real-time" significa rendering e simulazione dentro l'engine: lì niente HTTP, MCP o A2A.
- Kernel ed engine comunicano con chiamate dirette o stdio JSON-RPC.
- Kernel e server del modello possono usare HTTP su loopback.

## Cartelle

- `contracts/`: schemi, esempi, catalogo delle classi, suite di conformità.
- `engine-core/`: scena, delta, skill geometriche, verificatore, renderer.
- `agent-runtime/`: kernel, ruoli, inferenza, ciclo dream.
- `examples/`: scene minime riproducibili.
- `benchmarks/`: suite `train` e `validation`, misure. La suite `holdout` sta fuori dal repository.
- `tools/`: misura VRAM, validatore, report.
- `docs/`: specifica, roadmap, ADR, contratti, fonti.

## Regole per engine-core

- API deterministiche e testabili.
- Ogni snapshot è riproducibile da stato della scena, seed e camera.
- Stessa scena, stesso hash, su Windows e Linux.
- Ogni funzione grafica ha almeno un test o un esempio minimo.
- Un controllo non applicabile restituisce `not_applicable`, mai `pass`.

## Regole per agent-runtime

- Ogni ruolo produce JSON vincolato al proprio schema, con motivazioni brevi. Niente chain-of-thought salvata.
- Ogni correzione usa ID di entità stabili.
- Ogni decisione lascia un record con prove e motivo.
- I permessi si applicano nel kernel, non nel prompt.
- Ogni ruolo ha una versione `mock`, così i test girano senza GPU.
- Un ruolo nuovo va giustificato con un confronto contro la variante a un solo agente.

## Prima di considerare finita una modifica

- test unitari del modulo, scritti prima del codice;
- stanze casuali senza errori, se tocca geometria o verificatore;
- suite di conformità, se tocca l'engine;
- scena di esempio riproducibile, se tocca il rendering;
- misura di VRAM e RAM, se tocca rendering, inferenza o snapshot;
- ripetizione di un registro esistente con stato finale identico, se tocca kernel o delta;
- documenti aggiornati, se cambia un contratto o una decisione.

## Memoria GPU

- Picco totale: 10,5 GB. Renderer: 0,8 GB.
- Un solo modello caricato alla volta. Rendering e inferenza a turno.
- Nessuna crescita della memoria GPU condivisa rispetto alla misura a riposo.

## Non ancora

- LoRA o QLoRA: solo in M5, alle condizioni della roadmap.
- Engine nativo: solo se scatta una soglia dell'ADR-003.
- MCP e A2A: solo in M7.
- Zero-copy GPU, editor visuale, plugin marketplace, asset fotorealistici: fuori perimetro.

## Stile

- Modifiche piccole e verificabili.
- Un ADR per ogni decisione architetturale.
- Codice semplice, misurabile e facile da ispezionare.
- Documenta limiti e compromessi, non solo soluzioni.
- I numeri non misurati vanno indicati come *valore iniziale*.
