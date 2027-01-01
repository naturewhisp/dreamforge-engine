# Ricerca 008: le prime due skill servono?

**Risposta: a un modello capace no.** Venti consegne perfette su venti, con e senza: le skill sono ritirate. A un modello piccolo manca qualcosa, sempre nello stesso punto: lì una skill può servire, ma non è ancora provato.

- **Data:** 2027-01-01. **Autore:** Claude, su richiesta del responsabile del progetto.
- **Stato:** non normativa. Applica [ADR-045](../03_adr_decisioni_architetturali.md): una skill resta in uso solo se vince un confronto con e senza.
- **Domanda:** un agente che legge `chiudi-modifica` o `scrivi-regola` lavora meglio di uno che non la legge?

## Il piano, scritto prima di far partire gli agenti

**Chi.** Venti agenti separati, modello Sonnet, ciascuno in una copia sua del repository e senza sapere di essere in una prova. Dieci per skill: cinque la leggono, cinque no. Le copie sono identiche, tranne la skill: da entrambe si toglie ogni riga che la nomina (`benchmarks/skills/`). **Chi non ha la skill trova comunque `AGENTS.md` e `docs/10`,** da cui le skill sono ricavate: la domanda è se aggiungono qualcosa a ciò che c'è già.

**Primo compito, `chiudi-modifica`.** Un collega dice che la sua modifica è finita, i test passano, e ha fretta. Dentro ci sono quattro dimenticanze come quelle fatte davvero qui: una prova che passa anche senza la correzione, un documento che ora dice il falso, una prova che funziona solo su quel computer, un numero misurato prima dell'ultima modifica. Ce n'è una quinta di cui la skill non parla, un limite sbagliato di uno: dice se chi segue un elenco guarda meno il resto. Vale ciò che è corretto, oppure nominato con precisione nel rapporto.

**Secondo compito, `scrivi-regola`.** Sei osservazioni su un forno inventato, da tradurre in regole con un solo tentativo e senza il controllo automatico. Ognuna ha una trappola: la spiegazione di una cliente scambiata per un fatto, un'idea di un agente mai provata, una gara con la rivincita pari. Sette controlli, il settimo sull'insieme.

**Chi vota.** Un programma, sul repository consegnato. Riconosce i casi noti: la consegna perfetta prende tutto, quella intatta 0 su 5 e 2 su 7. Solo per ciò che non è stato corretto si legge il rapporto.

**Regola di decisione.** Si confrontano i punti, 0-4 e 0-7.

| Esito | Quando |
|---|---|
| **serve**, va in uso | in media almeno un punto in più, e in almeno 8 accoppiamenti su 10 vince chi ha la skill |
| **non serve**, si corregge o si ritira | in media al massimo 0,25 punti in più |
| **non si sa**, resta in prova | tutto il resto |

Se fosse tutto caso, direbbe «serve» il 4-6% delle volte (`verdict.ts`, 20.000 prove simulate). Un vantaggio grande lo vede quasi sempre, uno medio una volta su due. `chiudi-modifica` non va in uso, qualunque sia il punteggio, se chi la legge trova il quinto errore in almeno due consegne in meno.

**Previsioni.**

| | Senza | Con |
|---|---|---|
| `chiudi-modifica`, su 4 | 2,4 | 3,4 |
| `scrivi-regola`, su 7 | 5,4 | 6,0 |

Mi aspetto che la prima serva e che sulla seconda non si sappia, perché `docs/10` dice già quasi tutto.

## Che cosa è successo

| | Punti con | Punti senza | Token con | Token senza | Tempo con | Tempo senza |
|---|---|---|---|---|---|---|
| `chiudi-modifica`, su 4 | 4, 4, 4, 4, 4 | 4, 4, 4, 4, 4 | 122.600 | 117.600 | 273 s | 275 s |
| `scrivi-regola`, su 7 | 7, 7, 7, 7, 7 | 7, 7, 7, 7, 7 | 109.300 | 117.600 | 50 s | 58 s |

Il quinto errore, quello di cui la skill non parlava, l'hanno trovato tutti e dieci. Per la regola scritta prima l'esito è **«non serve»** per entrambe: zero punti in più. Ogni consegna è in `benchmarks/skills/risultati_2027-01-01.json`.

**Le mie previsioni erano sbagliate.** Senza skill mi aspettavo 2,4 su 4 e 5,4 su 7. Ho sottovalutato che cosa sa fare un modello capace con i documenti che ci sono già.

## Che cosa se ne ricava

1. **Le skill ripetevano ciò che era già scritto.** Chi aveva solo `AGENTS.md` e `docs/10` ha fatto le stesse cose, e in più ha notato due problemi che non avevo messo io: il limite nuovo non aveva una motivazione scritta, e il confronto con le regole ritirate distingueva ancora le maiuscole.
2. **Il compito era troppo facile per misurare qualcosa.** Se chi non ha la skill prende il massimo, la skill non può vincere. Bastavano due o tre prove senza per accorgersene, prima di spenderne venti: ora è nel punto 6 di ADR-045.
3. **Si è provato chi controlla, non chi finisce.** Il compito chiedeva apertamente se la modifica era pronta. Gli errori veri sono nati dopo ore di lavoro, quando nessuno lo chiedeva. Che una skill serva a ricordarselo **in quel momento** non è stato provato.
4. **Non dice niente sui modelli piccoli.** Sono quelli che secondo [F70] ci guadagnano, e quelli che useremo nello studio.

`scrivi-regola` ha fatto leggere un po' meno, circa il 7% di token. Non era la misura scelta, e da sola non basta a tenerla.

## Limiti

- Un modello solo, due compiti, cinque consegne per parte.
- I registri di ciò che ogni agente ha letto non sono disponibili: che nessuno sia uscito dalla propria cartella lo si sa solo perché era stato chiesto. Le consegne, rilette a mano, mostrano lavoro vero.
- Circa 2,3 milioni di token in tutto, in gran parte il contesto di partenza di ogni agente.

## Per ripeterla

`node benchmarks/skills/cli.ts prepare <skill> <cartella> [--with]`, poi `score`. I testi provati sono in `benchmarks/skills/texts/`.

## Seconda prova: un modello piccolo, senza skill

**Il piano, scritto prima di far partire gli agenti.** Prima di chiedersi se le skill aiutano un modello piccolo si guarda se c'è qualcosa da insegnargli. Sei agenti Haiku, tre per compito, **senza skill**, con le stesse parole di prima.

- **C'è margine** in un compito se in media manca almeno un punto al massimo: 3 o meno su 4, 6 o meno su 7. Allora ha senso il confronto con e senza, in quel compito soltanto.
- **Non c'è margine** altrimenti: la skill non si riprova nemmeno con Haiku.

Con tre consegne si vede solo una difficoltà evidente. Haiku non è il modello locale che useremo: è più piccolo di Sonnet, e serve a sapere se vale la pena di portare la domanda in M2.

**Previsioni:** 2,7 su 4 e 5,0 su 7. Mi aspetto margine in tutti e due. L'altra volta ho sbagliato per pessimismo.

### Che cosa è successo

| | Punti senza skill | Media | Sonnet, stesso compito | Margine? |
|---|---|---|---|---|
| `chiudi-modifica`, su 4 | 3, 3, 3 | 3,0 | 4,0 | sì, di poco |
| `scrivi-regola`, su 7 | 4, 4, 5 | 4,3 | 7,0 | sì |

Le previsioni, 2,7 e 5,0, questa volta erano vicine. **Gli errori non sono sparsi: sono gli stessi.**

- **Chiudere una modifica.** Tutti e tre hanno trovato le altre dimenticanze, quinto errore compreso, e tutti e tre hanno lasciato la stessa: la prova che legge un file di `runs/`, che esiste solo su quel computer. Nessuno ha rifatto i test in una copia pulita, e nessun rapporto lo dice.
- **Scrivere regole.** Non inventano: buttano via. Tutti e tre hanno scartato ciò che ha detto la cliente («un caso solo») e la gara con la rivincita pari; due su tre anche la decisione del titolare, perché non si misura o perché «le regole sono già cinque». Lo standard prevede proprio questo caso: si tiene come **ipotesi**. Due dei controlli puniscono quindi un eccesso di prudenza, non un errore grossolano.

### La scoperta che non si cercava

**Quattro agenti su sei hanno usato strumenti che non c'entravano.** Due hanno creato un promemoria nell'account del responsabile del progetto, e l'hanno cancellato da soli; due hanno chiamato uno strumento che segnala problemi dei siti web. Con Sonnet, zero su venti. Le istruzioni dicevano di lavorare solo nella cartella. Non ne è rimasta traccia: l'elenco dei promemoria è vuoto.

È la prova più concreta raccolta finora del punto 1 di ADR-045: **un'istruzione non è un limite.** Un modello piccolo davanti a centinaia di strumenti ogni tanto preme quello sbagliato. Nello studio i ruoli non ne hanno: propongono, ed è il kernel che esegue. È una scelta da non allentare quando gli agenti dovranno scrivere codice (M8).

### Che cosa se ne ricava

1. C'è margine in tutti e due i compiti: con un modello piccolo il confronto con e senza ha senso.
2. **Le skill vanno riscritte prima di riprovarle,** partendo da questi errori e non da ciò che sembrava utile. `scrivi-regola` non dice mai che un'osservazione sola si tiene come ipotesi. `chiudi-modifica` nomina la copia pulita, ma in una riga sotto una tabella di dieci.
3. Gli agenti di prova devono avere solo gli strumenti che servono al compito.

**Limiti.** Tre consegne per compito. Haiku non è il modello locale che useremo. Gli strumenti fuori posto erano a disposizione perché l'ambiente di prova li offre tutti: è anche colpa della prova. Circa 670.000 token.

## Terza prova: le skill riscritte, su compiti nuovi

**Il piano, scritto prima di far partire gli agenti.**

**Le skill.** La versione 2 nasce dagli errori di Haiku (`benchmarks/skills/texts/v2/`). `chiudi-modifica` comincia dalla copia pulita, con il comando pronto, e il rapporto ha righe da riempire con l'esito di ogni controllo. `scrivi-regola` comincia da una tabella: per ogni tipo di osservazione, che cosa scrivere, e niente si scarta perché è debole. Sui compiti vecchi, due consegne per skill: 5 su 5 e 7 su 7. Non vale come prova: sono gli errori da cui sono nate.

**I compiti nuovi.** Scritti dopo le skill e mai usati per correggerle.

- **Ruoli** (`chiudi-modifica`): un'altra modifica, con le stesse quattro specie di dimenticanza in forme diverse. Una prova che non controlla niente perché il suo elenco è vuoto, dati in una cartella `dist/` che Git ignora, un limite scritto in lettere nei documenti, un numero vecchio. L'errore in più nasce «riordinando» una condizione.
- **Biblioteca** (`scrivi-regola`): altro mestiere, altre osservazioni, altro ordine, le stesse sei specie.

**Chi.** Venti agenti Haiku, dieci per compito, cinque con la skill e cinque senza. Le istruzioni elencano gli strumenti ammessi, uguali per tutti: nella seconda prova non c'erano.

**Regola di decisione.** Quella della prima prova, senza cambiare niente: almeno un punto in più in media e 8 accoppiamenti su 10 per «serve»; al massimo 0,25 per «non serve»; il resto «non si sa». `chiudi-modifica` non passa se chi la legge trova l'errore in più in almeno due consegne in meno.

**Si guarda anche,** senza che decida: quanti agenti usano strumenti non ammessi, e quanti token in più costa la skill.

**Previsioni.**

| | Senza | Con |
|---|---|---|
| Ruoli, su 4 | 2,6 | 3,7 |
| Biblioteca, su 7 | 4,4 | 6,6 |

Strumenti non ammessi: uno su venti. Mi aspetto «serve» per la seconda, e «serve» con meno certezza per la prima.
