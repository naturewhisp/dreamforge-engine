# DreamForge Engine

Uno studio di agenti AI che progetta livelli 3D giocabili. Scrivi una frase; gli agenti studiano il concept, costruiscono il livello, dimostrano che si può finire e lo migliorano un passo alla volta. Tutto in locale, su una workstation Windows con 12 GB di VRAM.

> Gli agenti decidono tutto ciò che è decidibile. Il motore stabilisce ciò che è vero.

**Perché "Dream".** Di giorno la squadra crea. Di notte sogna quello che ha creato, ne analizza i difetti, valuta nuove soluzioni e impara, per applicarlo il giorno dopo. È un'analogia: il giorno è lo sviluppo, la notte è l'apprendimento. Si alternano secondo le fasi del progetto, non secondo l'orologio. Sviluppare funziona già in parte; imparare per ora vuol dire tirare le somme di ogni fase e rimisurare, immaginare soluzioni nuove arriva con M4.

**Stato:** il primo gioco, "Tetti al tramonto", è giocabile. Per ora lo progetta un programma senza AI, che farà da termine di paragone; il primo agente vero arriva con M2 ([a che punto siamo](docs/09_risultati_m1b.md)).

## Provarlo

Serve [Node.js](https://nodejs.org) 22.18 o successivo.

```text
npm install
npm test
npm run dreamforge -- verify examples/floating_chair.scene.json
npm run dreamforge -- snapshot examples/floating_chair.scene.json --out runs/immagini
```

DreamForge è il generatore: un gioco è una cartella con concept, design, livelli e prove, che di solito ha un repository suo. Qui c'è il prototipo, "Tetti al tramonto". Per giocare, costruisci la pagina del gioco e aprila con un piccolo server locale:

```text
npm run build:game -- examples/tetti-al-tramonto
npx serve examples/tetti-al-tramonto/dist
```

Per far progettare un livello nuovo (circa 6 minuti):

```text
npm run design -- --concept examples/tetti-al-tramonto/concept.json --out runs/prova --seed 7
```

Per far lavorare lo studio completo su un mandato, con registro e ripresa (da 5 a 12 minuti per partenza, ruoli ancora simulati):

```text
npm run studio -- --concept examples/tetti-al-tramonto/concept.json --mandate examples/tetti-al-tramonto/mandate.json --out runs/studio
npm run studio -- --replay --out runs/studio
```

Lo studio disegna le immagini per il Critic con Chrome o Edge, che devono essere installati; senza, aggiungi `--no-images`. Ctrl+C mette in pausa in meno di un secondo; lo stesso comando riprende da dove era, anche dopo un blocco o se manca la corrente. In pausa tutto sta in `studio.sqlite`, che si può copiare su un altro computer. Per chiudere un lavoro per sempre aggiungi `--finish`. Il secondo ripete il registro e controlla che ogni scelta torni.

Per rivedere le partite salvate dalla pagina del gioco:

```text
npm run plays -- examples/tetti-al-tramonto/levels/versions.json partita.json
```

Per vedere e guidare tutto da un posto solo, la **plancia**:

```text
npm run plancia
```

Mostra che cosa fanno gli agenti, a che punto è la roadmap, i documenti, i filmati e ciò che si è imparato. Da lì si mette in pausa, si riprende, si chiede di fermarsi a imparare e si parla con la squadra. Nelle preferenze si sceglie come lavora mentre usi il computer: cedendo il passo agli altri programmi, solo quando è libero, o al massimo. Si può spegnere il computer in qualsiasi momento: se la pausa l'hai messa tu aspetta te, altrimenti alla riapertura riparte da sola. Con `-- --lan` si apre anche dal telefono, sulla rete di casa; senza Chrome o Edge aggiungi `-- --no-images`.

Per sapere di quali strumenti del metodo ci si può fidare oggi, e per provare una regola nuova contro quella attuale:

```text
npm run method
npm run race -- examples/tetti-al-tramonto --starts 10 --jobs 4
```

La stessa gara si può far correre gratis sui computer di GitHub, una partenza per macchina: pagina **Actions**, **Gara**, **Run workflow**. Il verdetto compare sulla pagina dell'esecuzione. Per metterlo nel registro:

```text
gh run download <numero> -n risultati -D runs/gara
npm run race -- --race <nome> --collect runs/gara
```

Per filmare la partita del giocatore simulato (con `ffmpeg` installato salva anche il video):

```text
npm run film -- examples/tetti-al-tramonto/levels/versions.json --out runs/film --video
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
