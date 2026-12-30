# Il metodo alla prova di sé stesso: previsioni sigillate

- **Scritte il** 2026-12-30, prima di eseguire qualsiasi prova. Dopo il commit non si toccano.
- **Autore:** Claude, che è anche l'autore di gran parte del metodo. Conosceva già un dato: rimisurando due livelli di M1b il voto era sceso da 0,880 a 0,841 e da 0,888 a 0,863.
- **Idea del responsabile:** «proviamo il metodo sul metodo stesso».

Ogni prova mette un passaggio del metodo in un mondo in cui la verità è nota, e guarda se il metodo la trova. Dove si può il mondo è il motore vero; persone, previsioni e lezioni sono simulate, con parametri inventati: lì contano le conclusioni che reggono in tutto l'intervallo provato, non i singoli numeri.

| | Domanda | Che cosa si confronta | Previsione | Smentita se |
|---|---|---|---|---|
| E1 | Il ciclo si illude dei propri voti? | motore vero, stesse partenze, 200 tentativi: regole di oggi; vincitore rimisurato con prove nuove; semi nuovi ogni volta; 64 prove; tolleranza di `Q3` a 0,10 | oggi il voto è gonfiato di circa 0,03. Rimisurare chi vince toglie almeno due terzi dell'illusione e alza il voto vero di circa 0,007. Allargare la tolleranza alza il voto vero di circa 0,015 | l'illusione di oggi è sotto 0,01, o rimisurare non la dimezza |
| E2 | `P1` sa riconoscere una notte che è servita? | spargimento vero dei voti tra partenze (da E1), lezioni finte di valore noto | con la soglia attuale, due deviazioni standard, una lezione che vale 0,02 viene promossa meno di una volta su dieci, **anche con molte ripetizioni** | promossa più di una volta su tre |
| E3 | Quante persone servono per scegliere tra tre versioni? | persone finte con gusti e umore propri, voti da 1 a 5 | una persona sceglie la migliore circa sei volte su dieci; per arrivare a otto su dieci ne servono circa cinque | una basta già per otto su dieci |
| E4 | Quando un modello che non sa niente «batte la risposta banale» per caso? | la regola dell'ADR-024, dimensione per dimensione, con previsori inutili e utili | con i nostri numeri un previsore inutile viene promosso in una dimensione circa una volta su tre, e quasi sempre in almeno una delle undici | meno di una volta su dieci per dimensione |
| E5 | Le lezioni false si accumulano? | venti giochi di fila: lezione adottata subito, dopo una conferma, o adottata e tolta se non aiuta | adottare subito rende di più nei primi giochi ma dopo dieci giochi un terzo delle regole attive è falso; il migliore è adottare e poi ritirare | adottare subito resta il migliore fino alla fine |
| E6 | Inseguire il voto migliora anche il gusto? | tutti i gusti compatibili con i sei voti dati finora dal responsabile, sui livelli prodotti da E1 | dal livello ingenuo in poi voto e gusto salgono insieme; nell'ultimo terzo delle versioni il legame quasi sparisce (correlazione sotto 0,2) | nell'ultimo terzo la correlazione supera 0,5 |
| E7 | Distrazione o spigolo? Quale prova lo dice? | due mondi: chi cade per il posto, chi cade per il passaggio. Solo cadute; mira di ogni salto; stesso salto spostato alla fine | con le sole cadute al tetto 3 non si distingue mai; con la mira di tutti i salti bastano circa cinque partite; spostando il salto, circa tre | bastano le cadute |

**Che cosa mi aspetto in generale.** Il difetto più grave è in E2: una soglia che non si stringe quando aumentano le prove. Il più costoso è in E6: dopo un certo punto il ciclo lavora per il voto e non per chi gioca.

**Che cosa non si prova qui.** I ruoli veri: tutti gli agenti sono ancora simulati. La quota di sogni strani: provata nell'ADR-025.
