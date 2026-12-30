# Risultati della milestone M1b: ciclo completo

**Data:** 2026-12-27
**Stato:** attività concluse. Test verdi su Windows e Linux, immagini comprese. Resta da misurare la VRAM del renderer sulla workstation.

I ruoli sono ancora simulati: **nessuna AI ha progettato nulla**. Qui si prova il sistema che le starà attorno.

## 1. Criteri di uscita

| Criterio | Esito | Prova |
|---|---|---|
| Tutte le regole esercitate almeno una volta | **raggiunto** | ogni regola `R`, `K` e `Q` ha almeno un test |
| 200 proposte consecutive senza crash | **raggiunto** | 686 tentativi con misure vere, in due partenze |
| Ripetizione del registro con stato finale identico | **raggiunto** | 3.355 eventi ripetuti e 686 misure rifatte in un processo nuovo: nessuna differenza |
| Interruzione forzata e ripresa senza perdite | **raggiunto** | processo ucciso davvero a metà; in più, interruzione simulata dopo ogni salvataggio possibile |
| Nessun vicolo cieco mancato, nessun falso allarme | **raggiunto** | 600 livelli casuali, §2 |
| Renderer entro 0,8 GB di VRAM | **non eseguito** | serve la workstation: istruzioni al §7 |

Per controllare i test stessi sono stati inseriti 24 difetti di proposito nel kernel e nelle regole di gioco. La prima volta ne sono stati scoperti 19. Aggiunte le prove mancanti, 24 su 24.

## 2. Vicoli ciechi

Il giocatore simulato ora controlla che da ogni superficie fissa raggiungibile si arrivi al traguardo. La prova usa livelli casuali a cui si aggiunge una struttura di cui si conosce la risposta: una fossa senza uscita, una fossa con scale o ascensore, una terrazza da cui si torna.

| Semi | Livelli | Fosse | Mancate | Falsi allarmi | Superfici impreviste |
|---|---:|---:|---:|---:|---:|
| 1, 2, 3 | 600 | 150 | 0 | 0 | 0 |

"Superfici impreviste" sono quelle raggiunte da un vagabondo che preme comandi a caso e non previste dal controllo. I tre semi sono stati eseguiti dopo tutte le correzioni; il 3 non era mai stato usato per trovare difetti.

**Le prime esecuzioni non erano così pulite.** Hanno trovato tre difetti che i test scritti a mano non vedevano:

1. il giocatore simulato saltava solo sui bordi, quindi non saliva su un blocco appoggiato in mezzo a una superficie: 10 falsi allarmi su 40 livelli;
2. non scendeva su ciò che aveva sotto i piedi, e avrebbe potuto non vedere una fossa;
3. **nel gioco**, una piattaforma in discesa attraversava chi stava sotto. Ora lo schiaccia, e costa una vita.

Il terzo non era un errore del controllo ma del gioco: senza prove casuali sarebbe arrivato a chi gioca. I tre livelli pubblicati in M1a non hanno vicoli ciechi e conservano registrazioni e voti.

## 3. Il kernel al lavoro

Concept "Tetti al tramonto", 60 compiti da 8 tentativi al massimo, Critic simulato che approva sempre:

| Partenza | Tentativi | Versioni nuove | Voto del ciclo | Voto rimisurato | Fine |
|---|---:|---:|---:|---:|---|
| seme 1 | 310 | 23 | 0,880 | 0,841 | nessun altro miglioramento (`K4`) |
| seme 2 | 376 | 18 | 0,888 | **0,863** | compiti esauriti (`K5`) |

**Non è meglio di M1a.** Il ciclo semplice, con 320 tentativi e il seme 1, era arrivato a 0,887. Una spiegazione probabile, non verificata: il Director simulato resta sullo stesso aspetto per un intero compito. Più di metà dei tentativi è andata sul ritmo, 390 su 686, con 17 accettati. Quasi ogni modifica al ritmo peggiora la difficoltà, e la regola `Q3` la respinge.

Non è stato corretto: il Director simulato è un segnaposto. È però un'indicazione per quello vero, che dovrà saper cambiare aspetto prima.

**Esito dei 686 tentativi:** 407 peggioravano un aspetto, 126 erano bloccati (quasi sempre perché il traguardo non si raggiungeva), 79 non davano guadagno, 20 riproponevano un livello già visto, 13 erano delta vuoti, 41 accettati.

## 4. Partite di persone

- La pagina registra i comandi e, a fine partita, permette di salvarli in un file. Non invia nulla. *(Dal 2026-12-30 li salva anche nell'archivio della pagina, se c'è: `08`, §3.)*
- `npm run plays` rigioca il file e dice dove si cade e dove si smette, accanto alle previsioni del giocatore simulato. Provato con un browser vero: la partita si ripete identica, una copia modificata è respinta.
- Il protocollo della prova è in `08_protocollo_prove.md`. Soglie confermate il 2026-12-27, prova ancora chiusa. I semi 901, 902 e 903 sono riservati.

Durante lo sviluppo un test ha avviato per qualche minuto un progetto con il seme 901, prima che il blocco esistesse. È stato fermato e nessun risultato è stato salvato o letto, quindi il seme resta valido.

## 5. Separare gli oggetti e vedere se sono nascosti

**`resolve_penetration`** separa due oggetti che si compenetrano con lo spostamento più breve che non crea altri difetti. Provata su 300 mucchi casuali, 583 chiamate, contro una ricerca a forza bruta:

| Esito | Volte |
|---|---:|
| Scene rovinate | 0 |
| Rinunce | 2, entrambe giuste: una soluzione non c'era |
| Spostamento in più rispetto al migliore | al massimo 5 cm circa |

**`visibility`** misura con raggi sulla CPU quanta parte di un oggetto si vede da una camera. Un livello è ora bloccato se, dall'ultimo passaggio, si vede meno di un quarto del traguardo. I tre livelli di M1a e quello di M1b la superano senza modifiche.

## 6. Le immagini per il Critic

Per ogni versione che arriva al Critic il kernel disegna fino a sette viste: la camera della scena, dall'alto, d'angolo e quattro con gli occhi di chi gioca. Ogni vista ha tre file: colore, profondità, numero dell'oggetto in ogni pixel.

**Le immagini dicono il vero.** Oggetti e profondità sono confrontati, in circa 36.000 punti, con raggi calcolati sulla CPU da un altro codice: scene casuali con forme di ogni tipo, ruotate a caso. Meno dello 0,5% dei punti differisce e la profondità sbaglia meno di 3 cm. La prova fa parte dei test.

**I guasti sono provati davvero.** L'esecuzione del §3 è stata rifatta con le immagini. A metà è stato ucciso il browser, poi l'intero processo. Alla ripresa il lavoro è finito con **lo stesso livello, byte per byte**, dell'esecuzione senza immagini e senza guasti: 686 tentativi, 41 versioni fotografate, 8 MB in tutto. Un browser congelato, che non risponde e non cade, viene chiuso e riavviato (prova fatta a mano, su Linux). Se le immagini non arrivano, il Critic non viene interpellato e la versione entra con riserva.

**Durata.** 650 snapshot di fila da sette viste, nessuno fallito, con il riavvio previsto dopo 500. Qui, senza scheda grafica, uno snapshot richiede circa un secondo. Il browser si assesta sui 600 MB di RAM, con punte di 690. Undici minuti non dimostrano però che resti stabile per ore.

**Errori inseriti di proposito.** 26 nel renderer, nelle viste e nel collegamento con il kernel. La prima volta ne sono stati scoperti 24. Corrette le due prove troppo deboli, 26 su 26.

## 7. Da misurare sulla workstation

In due terminali, uno dopo l'altro entro pochi secondi:

```text
npm run snapshot:endurance -- 1000
npm run vram -- --label renderer --seconds 60
```

Il primo dice anche con quale scheda sta disegnando. Se compare `SwiftShader` o `llvmpipe` la GPU non è in uso, e la misura non vale.

## 8. Limiti noti

- Il Critic simulato apre le immagini e controlla che non siano vuote, ma non sa giudicarle. Luce, colori e composizione non li valuta ancora nessuno: tocca a M2.
- Le immagini mostrano blocchi semplici, non le decorazioni che la pagina del gioco aggiunge a mano.
- Le parti di un livello che si muovono sono fotografate nella posizione di partenza.
- `K6_memory` è provata con un segnale finto. Il collegamento con la misura vera della memoria si fa in M2.
- Una sola esecuzione alla volta per registro. Due processi sullo stesso file non sono previsti.
- Il controllo dei vicoli ciechi eredita i limiti del giocatore simulato: cammina solo su blocchi non ruotati.
- Il tempo di reazione non è misurato, perché oggi i pericoli sono fermi (specifica, §5.4).
