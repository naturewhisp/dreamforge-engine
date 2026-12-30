# Ricerca 001: salti lunghi o ostacoli?

- **Data:** 2026-12-30. **Autore:** Claude, nel ruolo di Ricercatore.
- **Stato:** non normativa. Propone ipotesi; decidono il motore e le persone.
- **Domanda:** come si rende un livello di salti più difficile senza innervosire, e perché annoia dove è vuoto?
- **Serve a:** "Tetti al tramonto", dopo le risposte del primo pilota (ADR-024).

## Risposta breve

Chi fa questo mestiere **non prende la difficoltà dalla larghezza del salto**. Tiene i salti ben sotto il massimo e usa il margine per metterci degli ostacoli. È la stessa cosa detta dal pilota: noia senza ostacoli, nervoso ai salti lunghi.

La previsione sigillata del 28 dicembre aveva indovinato il punto debole ma sbagliato il motivo. Questa ricerca, fatta prima, avrebbe suggerito quello giusto.

## Che cosa dicono le fonti

| Fonte | Che cosa ne ricaviamo | Letta |
|---|---|---|
| [Yacht Club Games, *Specter of Torment*](https://www.yachtclubgames.com/blog/specter-of-torment-level-design-deep-dive-5-of-5) | Il personaggio salta al massimo 5 caselle, ma il gioco ne chiede 3 o 4: tra il 60% e l'80% del massimo. La sfida viene da nemici e pericoli. Un vuoto al limite è anche ambiguo: chi gioca non sa se si può fare | estratto della pagina |
| [Dutta e altri, CHI 2026](https://users.aalto.fi/~hamalap5/publications/CHI2026_player_experience.pdf) | 152.143 recensioni di 9.107 giochi. Con il voto si muovono soprattutto gioia (0,53), padronanza (0,40) e, al contrario, noia (-0,40) e rabbia (-0,36). La noia viene spesso attribuita alla ripetizione. Misura ciò che le persone scrivono, non ciò che provano | estratto |

## Che cosa misura il nostro motore

Salto in piano tra due tetti da 5 m, 300 prove con errori umani:

| Vuoto | 3 m | 3,5 m | 4 m | 4,5 m | 5 m | 5,2 m |
|---|---:|---:|---:|---:|---:|---:|
| Riesce | 100% | 100% | 83% | 51% | 18% | impossibile |

Il massimo sta tra 5 e 5,2 m, quindi la fascia comoda arriva a circa **4,1 m**. Nella versione pubblicata la superano **8 passaggi su 15**. Anche le due varianti della prova alla cieca ne hanno ancora sette: il mestiere suggerisce di andare più in là.

## Che cosa non ho trovato

- Uno studio che misuri con persone il rapporto tra vuoto e salto massimo in un gioco 3D. La regola viene da un gioco 2D a caselle, e da chi l'ha fatto: è esperienza, non un esperimento.
- Giochi vicini al nostro con dati pubblici su dove le persone smettono. La ricerca è stata breve: due interrogazioni e due pagine.

## Ipotesi da provare

1. Nessun vuoto obbligatorio oltre l'80% del massimo; quelli più larghi solo per le deviazioni facoltative.
2. La curva di difficoltà cresce con ostacoli diversi, non con i centimetri.
3. Mai più di 6 secondi senza qualcosa da fare (*valore iniziale*, da calibrare con le persone).

La prova alla cieca aperta oggi verifica la seconda.
