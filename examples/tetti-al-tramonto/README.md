# Tetti al tramonto

Un gioco di salti in 3D nel browser: da un tetto all'altro di una città al tramonto, raccogliendo monete, fino alla lanterna. È il **prototipo** di DreamForge: il caso su cui si misurano motore, giocatore simulato e giudizi. Per questo sta qui; i giochi successivi avranno un repository loro, con questa stessa forma (ADR-030).

| Che cosa | Dove |
|---|---|
| Che gioco è e perché è cambiato | [`design.md`](design.md), `concept.json`, `mandate.json` |
| Le versioni del livello, con le partite che dimostrano che si può finire | `levels/` |
| Previsioni sigillate e risposte di chi ha giocato | `playtests/` |
| Che cosa abbiamo imparato | [`lessons/`](lessons/001_combinare_non_aggiungere.md) |

## Costruirlo

```text
npm run build:game -- examples/tetti-al-tramonto
npx serve examples/tetti-al-tramonto/dist
```

La costruzione si ferma se un livello è cambiato dopo essere stato misurato.

I file delle previsioni si trovavano in `benchmarks/taste/`: i commit che ne provano la data sono `b086fc9` e `cb231e4`.
