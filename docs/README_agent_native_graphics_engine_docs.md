# Documentazione di DreamForge Engine

**Versione:** 2.2, 2026-12-27

| Documento | Contenuto | Da leggere quando |
|---|---|---|
| [`01` Specifica tecnica](01_specifica_tecnica_agent_native_graphics_engine.md) | che cosa si costruisce, come decidono gli agenti, architettura | per primo |
| [`02` Roadmap](02_roadmap_implementazione_agent_native_graphics_engine.md) | milestone e criteri di uscita | per sapere che cosa fare adesso |
| [`03` ADR](03_adr_decisioni_architetturali.md) | decisioni, motivi e alternative | prima di cambiare una scelta |
| [`04` Contratti dati](04_contratti_dati.md) | formati, regole, tabelle | quando si scrive codice |
| [`05` Ricerca e fonti](05_ricerca_e_fonti.md) | prove usate e loro solidità | per verificare un'affermazione |
| [`06` Risultati di M0](06_risultati_m0.md) | verificatore geometrico: misure e scoperte | per sapere quanto è affidabile |
| [`07` Risultati di M1a](07_risultati_m1a.md) | primo livello giocabile, fin dove si arriva senza workstation | per capire il gioco e i voti |
| [`08` Protocollo delle prove](08_protocollo_prove.md) | come si prova un livello con persone vere | prima di farlo giocare |
| [`09` Risultati di M1b](09_risultati_m1b.md) | kernel, vicoli ciechi, partite registrate, immagini per il Critic | per sapere a che punto siamo |
| [`11` Compiti fissi di M2](11_compiti_m2.md) | come si confrontano i modelli, e come si sceglie | prima di provarne uno |
| [`10_regole_di_progetto.md`](10_regole_di_progetto.md) | lo standard per far nascere le regole di un progetto, qualunque sia | 
| [`ricerche/`](ricerche/001_salti_e_ostacoli.md) | una domanda di design per scheda, con fonti e ipotesi | prima di cambiare il design di un gioco |

Le skill sono in [`skills/`](../skills/da-osservazione-a-regola/SKILL.md), con le schede, ritirate comprese, in [`skills.json`](../skills.json) (ADR-045).

Per cercare in tutti i progetti insieme: `npm run knowledge -- "domanda"`. Con Claude Code il server MCP `studio` è già in `.mcp.json`: cerca le cartelle `cymatica` e `aura` accanto a questa.

Le regole per chi lavora sul repository, persone o agenti di sviluppo, sono in [`AGENTS.md`](../AGENTS.md).

Se due documenti si contraddicono, vale quest'ordine: ADR, contratti, specifica, roadmap. La contraddizione va comunque corretta.
