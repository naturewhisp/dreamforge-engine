# DreamForge Engine

Un motore 3D guidato da una squadra di agenti AI autonomi. Assegni una missione e dei limiti; gli agenti decidono da soli che cosa costruire, verificano il risultato, correggono gli errori e imparano tra un'esecuzione e l'altra. Tutto in locale, su una workstation Windows con 12 GB di VRAM.

> Gli agenti decidono tutto ciò che è decidibile. Il motore stabilisce ciò che è vero.

**Stato:** completato lo sviluppo di M0, cioè contratti dati e verificatore geometrico. Mancano due verifiche su Windows ([dettagli](docs/06_risultati_m0.md)). Non ci sono ancora rendering né agenti: arrivano con M1 e M2.

## Provarlo

Serve [Node.js](https://nodejs.org) 22.18 o successivo.

```text
npm install
npm test
npm run dreamforge -- verify examples/floating_chair.scene.json
```

L'ultimo comando esamina una sedia sospesa a 35 cm da terra e la respinge. Per correggerla e controllare di nuovo:

```text
npm run dreamforge -- apply examples/floating_chair.scene.json examples/lower_chair.delta.json --out fixed.json
npm run dreamforge -- verify fixed.json --base examples/floating_chair.scene.json --target support:chair_01
```

## Documenti

- [Documentazione](docs/README_agent_native_graphics_engine_docs.md)
- [Specifica tecnica](docs/01_specifica_tecnica_agent_native_graphics_engine.md)
- [Roadmap](docs/02_roadmap_implementazione_agent_native_graphics_engine.md)
- [Regole per contribuire](AGENTS.md)
