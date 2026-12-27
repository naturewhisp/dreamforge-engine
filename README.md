# DreamForge Engine

Uno studio di agenti AI che progetta livelli 3D giocabili. Scrivi una frase; gli agenti studiano il concept, costruiscono il livello, dimostrano che si può finire e lo migliorano un passo alla volta. Tutto in locale, su una workstation Windows con 12 GB di VRAM.

> Gli agenti decidono tutto ciò che è decidibile. Il motore stabilisce ciò che è vero.

**Stato:** il primo livello è giocabile. Per ora lo progetta un programma senza AI, che farà da termine di paragone; il primo agente vero arriva con M2 ([a che punto siamo](docs/07_risultati_m1a.md)).

## Provarlo

Serve [Node.js](https://nodejs.org) 22.18 o successivo.

```text
npm install
npm test
npm run dreamforge -- verify examples/floating_chair.scene.json
```

Per giocare, costruisci la pagina e aprila con un piccolo server locale:

```text
npm run build:game
npx serve dist/rooftops
```

Per far progettare un livello nuovo (circa 6 minuti):

```text
npm run design -- --concept examples/games/rooftops/concept.json --out runs/prova --seed 7
```

Il comando `verify` esamina una sedia sospesa a 35 cm da terra e la respinge. Per correggerla e controllare di nuovo:

```text
npm run dreamforge -- apply examples/floating_chair.scene.json examples/lower_chair.delta.json --out fixed.json
npm run dreamforge -- verify fixed.json --base examples/floating_chair.scene.json --target support:chair_01
```

## Documenti

- [Documentazione](docs/README_agent_native_graphics_engine_docs.md)
- [Specifica tecnica](docs/01_specifica_tecnica_agent_native_graphics_engine.md)
- [Roadmap](docs/02_roadmap_implementazione_agent_native_graphics_engine.md)
- [Regole per contribuire](AGENTS.md)
