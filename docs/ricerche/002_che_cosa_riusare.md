# Ricerca 002: che cosa riusare da Cymatica e Aura

- **Data:** 2026-12-30. **Autore:** Claude, nel ruolo di Ricercatore.
- **Stato:** non normativa.
- **Domanda:** quali parti degli altri due progetti servono ai prossimi giochi, e con quanta fatica?

## Risposta breve

La musica di Cymatica si può usare **subito**, come programma che scrive un file audio. Da Aura conviene prendere l'avvio del modello locale, già previsto in M2, e la voce italiana, quando servirà. Si riusano programmi e metodi interi: copiare pezzi di codice tra tre linguaggi diversi creerebbe tre versioni da mantenere.

## Cymatica: provato

Il motore musicale è in C++ per Windows. Compilato qui su Linux, fuori dal suo repository:

| Misura | Valore |
|---|---|
| Modifiche necessarie | tre righe, per una differenza di tipi tra compilatori |
| Un brano di 69 secondi | generato in 0,8 secondi, 48 kHz stereo |
| Ripetibilità | due esecuzioni, file identici |
| Stesso brano registrato su Windows | stessa impronta della composizione (`741e6353448fb369`) e stesso picco |

Il file audio di Windows non è identico byte per byte, la composizione sì. Nessuna modifica è stata fatta nel repository di Cymatica.

## Il catalogo

| Pezzo | Da | A che cosa serve qui | Come | Quando |
|---|---|---|---|---|
| Compositore di brani da 60-90 s, con sezioni A, B, A' | Cymatica | musica originale per ogni livello; le sezioni possono seguire le parti del percorso | programma esterno: seme in ingresso, WAV in uscita | M3, disciplina suono |
| Giocatore simulato con vista in ritardo | Cymatica, ricerca di M4 | ritarare il nostro, che oggi non vede (lezione 002) | metodo e valori di partenza | M2 |
| Ascolti alla cieca e previsioni scritte prima | Cymatica | metodo per i giudizi delle persone (ADR-024) | già ripreso | fatto |
| Avvio e controllo di `llama-server` | Aura | modello locale su Windows | configurazione già collaudata | M2 |
| Scheda dell'agente (`agent_card.dart`) | Aura | la scheda dei ruoli chiesta dall'ADR-005: ha già ingressi, uscite, tempo massimo e ripiego | stessi campi | M2 |
| Pulizia delle risposte del modello | Aura | uscite non valide | elenco dei casi da provare | M2 |
| Voce italiana senza componenti GPL | Aura | un narratore o un personaggio | programma esterno | quando un gioco lo chiede |
| Download verificato e installer per Windows | Aura | distribuire un gioco finito | procedura | dopo l'MVP |

## Regole di riuso

1. Un pezzo riusato resta **nel suo progetto**: qui entra un programma con una versione precisa e un contratto di ingresso e uscita.
2. Prima di adottarlo si prova sul nostro problema, come qualunque altra alternativa.
3. Le correzioni tornano al progetto di origine.

## Che cosa non ho verificato

- Se la musica di Cymatica **sta bene** con questo gioco: è nata per un altro genere. Lo decide chi ascolta.
- Il costo di farla cambiare durante la partita: qui è un file fisso.
- Le licenze verso terzi: Aura è MIT, Cymatica e DreamForge non hanno ancora una licenza. Tra progetti dello stesso autore non è un ostacolo.
