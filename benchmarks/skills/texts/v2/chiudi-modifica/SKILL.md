---
name: chiudi-modifica
description: Da usare quando si sta per dire che una modifica a questo repository è finita, prima di fare un commit, di inviare un branch o di proporre l'unione a main.
---

# Chiudere una modifica

Sul tuo computer ci sono file che gli altri non hanno. Chi userà la modifica riceve solo ciò che è nei commit. Comincia da lì.

## 1. Le prove in una copia pulita, prima di tutto il resto

```sh
copia=$(mktemp -d)
git clone -q . "$copia"
ln -s "$PWD/node_modules" "$copia/node_modules"
(cd "$copia" && npm test)
```

Se qui passano e là no, la modifica si appoggia a un file che Git non conosce: ignorato, mai aggiunto, o fuori dal repository. Mettilo in un commit, oppure scrivi i dati dentro la prova. Rifallo dopo il tuo ultimo commit.

## 2. Poi, una per volta

1. **Ogni prova nuova:** togli la correzione che dovrebbe proteggere. La prova deve fallire, e per quel motivo. Poi rimettila.
2. **Ogni numero nei documenti:** riesegui adesso il comando da cui viene.
3. **Ogni valore cambiato nel codice:** cercalo nei documenti con `grep`, anche scritto in lettere.
4. **Ogni condizione cambiata:** provala sul confine, e sul caso che la modifica non nomina.
5. `npm run typecheck`, e `npm run rules -- <cartella>` per ogni progetto che ha un `rules.json`.

## 3. Il rapporto ha tutte queste righe

```text
Copia pulita: quante prove passano là, dopo l'ultimo commit
Prove nuove: per ognuna, che cosa dice quando si toglie la correzione
Numeri: quali ho rieseguito, e quanto fanno ora
Corretto: che cosa
Non provato: che cosa, e perché
Da decidere: che cosa, e a chi spetta
```

Una riga che non sai riempire è un controllo che non hai fatto: fallo, poi scrivila.
