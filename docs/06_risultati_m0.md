# Risultati della milestone M0

**Data:** 2026-12-27
**Stato:** sviluppo completato. Mancano due verifiche che richiedono Windows.

## 1. Criteri di uscita

| Criterio | Esito | Prova |
|---|---|---|
| Verificatore corretto sul 100% delle dieci scene di verifica, senza falsi allarmi | **raggiunto**, con la riserva del §3 | 140 casi su 140 |
| Hash identici su Windows e Linux | **da confermare su Windows** | su Linux coincidono TypeScript e un'implementazione indipendente in Python; su Windows lo dirà il primo push, con `.github/workflows/ci.yml` |
| Stesso delta sulla stessa base, stesso hash | **raggiunto** | test automatici |
| Base della VRAM registrata | **da fare sulla workstation** | strumento pronto, comando al §5 |

## 2. Accuratezza del verificatore

| Prova | Quantità | Difetti mancati | Falsi allarmi |
|---|---:|---:|---:|
| Set sintetico, 20 scene con errori programmati | 280 casi | 0 | 0 |
| Stanze casuali, quattro semi diversi | 6.000 stanze, 432.655 oggetti, 108.448 difetti | 0 | 0 |

- **Errore massimo di misura** nelle stanze casuali: 0,007 mm. Con oggetti inclinati, o tondi su superfici piccole, i test garantiscono 1 mm e 0,2 mm.
- **Tolleranza fissata:** 5 mm. Sulle scene corrette di calibrazione il rumore massimo era circa 0,02 mm, quindi il margine è ampio. Il difetto più piccolo inserito nelle stanze casuali è di 6 mm ed è sempre stato visto.
- **Tempo:** circa 7 ms per una stanza di 72 oggetti, senza GPU. La verifica non sarà il collo di bottiglia del ciclo.

## 3. Riserva sul metodo

Le dieci scene di verifica dovevano restare nascoste fino al termine della calibrazione. Non è andata così: sono state eseguite insieme alle altre prima di fissare le tolleranze. Le tolleranze non sono cambiate dopo, ma quelle scene non valgono come prova alla cieca.

La prova sostitutiva sono le stanze casuali. La prima esecuzione ha trovato 984 falsi allarmi e 1 difetto mancato su 72.000 oggetti, che il set scritto a mano non aveva visto. Dopo le correzioni sono stati usati anche semi mai provati prima.

## 4. Che cosa abbiamo scoperto

1. **La libreria di collisioni non basta da sola.** Rapier a volte segnala un contatto con un oggetto mancato per pochi millimetri (fino a 14), dà una direzione casuale quando due superfici si sfiorano, e misura le capsule con errori fino a 7 mm. Il modulo `geometry.ts` compensa questi tre casi.
2. **Un set scritto a mano è troppo gentile.** Le prove casuali vanno mantenute per ogni nuovo controllo.
3. **Il contratto aveva lacune.** Mancavano l'operazione `set_support`, il campo `quantity`, il lato orizzontale nel catalogo e una regola per l'oggetto cancellato invece che corretto.

## 5. Che cosa resta da fare sulla workstation

Con Windows appena avviato e nessun programma aperto:

```text
npm install
npm test
npm run vram -- --label riposo --seconds 60
```

Il risultato finisce in `benchmarks/vram/riposo.json` e va salvato nel repository. Lo strumento è stato provato solo con dati di esempio: la lettura della memoria condivisa è la parte da controllare, confrontandola con Gestione attività.

## 6. Limiti noti

- Un oggetto sul bordo del tavolo, che cadrebbe, risulta appoggiato fino all'arrivo del controllo `stability` in M3.
- Nelle stanze casuali gli oggetti sono in piedi, ruotati solo attorno all'asse verticale. Le inclinazioni sono coperte da test dedicati e dalla rampa del set sintetico.
- Il catalogo ha 24 classi, con dimensioni stimate a buon senso e non ricavate da una fonte.
