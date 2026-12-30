# Ricerca 003: il metodo alla prova di sé stesso

- **Data:** 2026-12-30. **Autore:** Claude, che è anche l'autore di gran parte del metodo.
- **Idea del responsabile:** «proviamo il metodo sul metodo stesso: fai una serie di simulazioni per trovare miglioramenti o problemi».
- **Stato:** non normativa. Le correzioni che ne derivano sono nell'[ADR-032](../03_adr_decisioni_architetturali.md), accettata lo stesso giorno.
- **Previsioni sigillate prima:** [`benchmarks/method/predictions.md`](../../benchmarks/method/predictions.md), commit `a1252c3`. E8 è stata aggiunta dopo, quando è arrivata una partita nuova.
- **Codice:** `tools/spikes/method/`.

## In breve

| | Domanda | Risposta | Previsione |
|---|---|---|---|
| E1 | Il ciclo si illude dei propri voti? | Poco: 0,009. E correggerlo come volevo peggiora i livelli | **sbagliata** |
| E2 | La regola di promozione riconosce una notte servita? | No: più si prova, meno promuove | giusta |
| E3 | Quante persone per scegliere tra tre versioni? | Una sceglie bene 5 volte su 10; ne servono 8 per arrivare a 8 su 10 | ottimista: 6 su 10, e cinque persone |
| E4 | Un modello che non sa niente può essere promosso? | Sì, circa una volta su tre per dimensione | giusta |
| E5 | Conviene usare subito una lezione nuova? | Sì se quasi tutte sono vere, no se lo è meno della metà | **sbagliata**: credevo in «adottare e poi ritirare» |
| E6 | Inseguire il voto migliora il gusto? | All'inizio sì; alla fine il legame è debole, ma non dannoso | in parte |
| E7 | Distrazione o spigolo? | Lo dice la mira, in 2-7 partite. Le cadute no | in parte: spostare il salto non serve |
| E8 | Il giocatore simulato sa **dove** si cade? | **No, non meglio del caso** | non prevista |

Su sette previsioni, due giuste, tre in parte, due sbagliate.

## Che cosa va bene com'è

**Il ciclo che migliora i livelli (E1).** Volevo correggerlo: chi vince si rimisura con prove nuove, così il voto non si illude. Con il motore vero e 200 tentativi per partenza **la mia correzione peggiora i livelli**.

| Regola, cinque partenze uguali per tutte | Voto creduto | Voto vero | Contro oggi | Partenze migliori |
|---|---:|---:|---:|---:|
| **Oggi** | 0,881 | 0,872 | | |
| Chi vince si rimisura con prove nuove | 0,825 | 0,820 | −0,052 ± 0,020 | 0 su 5 |
| `Q3` più tollerante: 0,10 invece di 0,02 | 0,908 | 0,896 | +0,024 ± 0,017 | 4 su 5 |
| Tutte e due | 0,871 | 0,866 | −0,005 ± 0,014 | 2 su 5 |

Il motivo si misura. Due versioni vicine, confrontate con gli stessi dadi, hanno una differenza che balla di 0,005; con dadi diversi balla di 0,020, quattro volte tanto. Usare sempre lo stesso seme sembrava una scorciatoia, invece è ciò che fa funzionare il confronto. L'illusione che resta è piccola e la rimisura finale, già prevista, basta.

**Una pista da seguire: `Q3` meno severa.** Lasciar perdere fino a 0,10 in un aspetto, invece di 0,02, sembra aiutare: 4 partenze su 5 con la regola di oggi, 5 su 5 quando si rimisura chi vince. Il guadagno è però piccolo rispetto allo spargimento, e tocca il principio «non si perde terreno in nessun aspetto». Prima di cambiarlo servono una ventina di partenze: sul PC è una notte di lavoro.

**Le tre voci separate (ADR-024).** Motore, modello e persone vedono cose diverse: tenerle distinte ha permesso di accorgersi di tutto ciò che segue.

## Che cosa non va

### 1. Il giocatore simulato non sa dove si cade (E8)

È il problema più serio, perché il 30% del voto di un livello dipende da lui. L'ADR-024 chiede ai modelli di battere la risposta banale prima di essere creduti; al giocatore simulato non l'avevamo mai chiesto.

| Cinque partite, 17 cadute | Simulato | Tirando a caso |
|---|---:|---:|
| Cadute sui cinque passaggi creduti più difficili | 2 | 5,7 |
| Contando ogni posto una volta sola | 1 su 10 | 3,3 |
| Senza il tetto 3 | 1 su 6 | 2,0 |

Dire «si cade ugualmente dappertutto» descrive le cadute vere meglio di lui. In totale ne prevede 27, e sono state 17.

*Cautela:* una persona sola, che conosce il livello, da due dispositivi diversi. Basta per smettere di fidarsi, non per sapere come correggerlo.

**Resta valido** ciò che il simulato dimostra giocando: che il livello si può finire e che non ci sono vicoli ciechi. Non è valido quanto è difficile ogni passaggio.

### 2. La regola che promuove le lezioni non promuove mai (E2)

`P1` chiede che il guadagno superi due deviazioni standard della configurazione attuale. Quella soglia **non si stringe quando si prova di più**. Tra una partenza e l'altra il voto vero balla di circa 0,04, quindi servirebbe un guadagno di 0,08: enorme.

| Una lezione che vale 0,04 viene promossa | 3 partenze | 10 | 20 | 40 |
|---|---:|---:|---:|---:|
| Regola attuale | 27% | 7% | 1% | 0% |
| Confronto tra medie | 26% | 68% | 92% | 100% |

La seconda riga usa l'errore della differenza tra le medie. Una lezione che non vale nulla passa 5 volte su 100. Una lezione da 0,02 resta difficile da vedere: 45% con 20 partenze, 72% con 40. Aiuta usare le stesse partenze da una parte e dall'altra: i risultati si somigliano (correlazione da 0,4 a 0,8).

### 3. Un modello può guadagnare voce per caso (E4)

La regola dice: consultivo finché non batte la risposta banale. Un previsore che tira a indovinare la batte nel 31% dei casi con tre livelli e cinque persone, e nel 39% con tre livelli e una persona. Su undici dimensioni, almeno una la vince quasi sempre.

Contemporaneamente la regola è ingiusta con chi è bravo: con 30 livelli lo riconosce solo 3 volte su 4, perché l'errore sui voti dipende soprattutto da quanto è generoso chi vota.

Meglio chiedere se **ordina i livelli come le persone**:

| Promosso, con cinque persone | 3 livelli | 6 | 12 | 20 |
|---|---:|---:|---:|---:|
| Chi non sa niente | 5% | 5% | 5% | 5% |
| Chi è bravo | 17% | 57% | 91% | 99% |

Conta il numero di **livelli**, più di quello delle persone. Con tre livelli non si può promuovere nessuno.

### 4. Le lezioni si adottano troppo presto (E5)

| Lezioni vere, su 10 | Conviene |
|---|---|
| 9 | usarle subito |
| 7-8 | quasi uguale |
| 6 | dipende: se una lezione falsa costa quanto rende una vera, meglio una prova prima di usarla; se costa la metà, usarla subito |
| 4 o meno | una prova prima di usarla. Usarle subito può fare peggio che non averne nessuna |

Adottare tutto e ritirare ciò che non aiuta, che era la mia previsione, non è mai la scelta migliore: con molte lezioni in uso non si capisce di chi è il merito.

E noi quante ne azzecchiamo? Dai due piloti: **che cosa** sarebbe successo, 3 volte su 3 (classifica, punto debole, preferita; le cadute, previste dal simulato, no); **perché**, 0 su 3 (primo pilota: ripetitivo, ed erano i salti lunghi; secondo: non previsto; piattaforma mobile: doveva innervosire, ed è piaciuta). Le lezioni sono tutte dei «perché». Sono numeri minuscoli, ma indicano da che parte sbagliare: prima una conferma, poi l'uso.

### 5. Una persona non basta per scegliere, ma basta per scegliere tra finalisti (E3, E6)

Con una persona sola la preferita è davvero la migliore circa una volta su due; con otto persone, otto su dieci. Se dà 5 a una e 4 alle altre, come nel secondo pilota, la preferita è la migliore nel 56% dei casi, sopra la media delle tre nel 73%. Chiedere la classifica oltre ai voti aiuta solo quando si è da soli.

Se però lo scopo è il **suo** gusto, una persona è il giudice giusto. Tra livelli finali nati da partenze diverse, il voto automatico non dice quale preferirà: il legame tra voto e gusto è zero (−0,02, ma può andare da −0,77 a 0,79 a seconda di quale sia il suo vero gusto).

Lungo il ciclo invece il voto serve. Ho preso tutti i gusti compatibili con i sei voti dati finora:

| Parte del ciclo | Voto automatico | Gusto, da 1 a 5 | Migliora per |
|---|---:|---:|---:|
| Primo terzo | +34 punti | +1,8 | il 97% dei gusti |
| Secondo | +14 | +0,8 | l'80% |
| Ultimo | +4 | +0,2 | il 66% |

Temevo che alla fine il ciclo lavorasse solo per il voto: non è dimostrato. Rende sempre meno, ed è lì che il tempo di una persona vale di più di altri tentativi.

## Limiti

- Persone, modelli e lezioni di E3, E4, E5 ed E7 sono inventati. Ho provato più combinazioni e riporto ciò che regge in tutte; i numeri singoli sono del caso medio.
- E1 usa il progettista senza AI, un solo concept e cinque partenze invece delle otto che avevo in programma. Delle sei regole previste ne ho provate quattro: mancano «semi nuovi ogni volta» e «64 prove», perché il motore è lento (da 2 a 20 minuti per partenza).
- E6 ricava tutti i gusti da sei voti di una persona: dice quanto poco sappiamo, più che come stanno le cose.
- Chi ha scritto il metodo ha scritto anche le prove. La difesa sono le previsioni sigillate, che infatti sono in parte sbagliate.
