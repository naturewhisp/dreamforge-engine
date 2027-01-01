# Ricerca 005: che cosa si vede, e a che ritmo

- **Data:** 2026-12-31. **Autore:** Claude, nel ruolo di Ricercatore.
- **Stato:** non normativa. Propone ipotesi; decidono il motore e le persone.
- **Domande, dal responsabile del progetto dopo sei partite:** l'inclinazione della telecamera cambia ciò che si capisce? E una musica che scandisce i salti può portare al ritmo giusto?
- **Dati:** sette partite di una persona sola, da un Chromebook con tastiera ([archivio](../../examples/tetti-al-tramonto/playtests/archivio_2026-12-31.jsonl)): quattro «Da sola», tre «Con te». Si rifà con `node tools/spikes/method/sight_and_rhythm.ts examples/tetti-al-tramonto/levels/versions.json <archivio>`.

## Risposta breve

- **Telecamera: sì, vale una prova.** Si sbaglia soprattutto sugli spuntoni, e quasi sempre perché si frena troppo presto in aria. Forse manca di vedere dove si atterra.
- **Musica: l'idea è buona, ma oggi il livello non ha un ritmo da seguire.** Prima si costruisce il livello su un battito, poi si chiede la musica.

## Dove e come si sbaglia

Otto incidenti: sei sugli spuntoni, due nel vuoto. Dei sei, due sono senza saltare. Gli altri quattro, a confronto con i salti riusciti sugli stessi tetti (3 e 10):

| | Presi (4) | Scavalcati (14) |
|---|---|---|
| Direzione lasciata dopo | 0,12 - 0,30 s | 0,35 - 0,53 s, tranne due (0,13 e 0,27) |
| Strada in volo | 1,2 - 2,1 m | 2,1 - 3,5 m |

La distanza allo stacco è la stessa, circa un metro: l'errore avviene **in volo**. Un salto pieno copre circa 4,5 m, ma dietro gli spuntoni ce ne sono solo 2,2 prima del bordo, quindi bisogna frenare. Chi frena un attimo prima ci atterra sopra.

**Il salto da spigolo a spigolo non c'entra.** Dal tetto 3 al 4 è riuscito al primo tentativo in tutte e sette le partite, compreso quello lungo di «Da sola». La regola `primo-spigolo-corto` da qui non riceve aiuto. Va però provata dal telefono.

**Distrazione iniziale?** Gli spuntoni del tetto 3, i primi del livello, sono stati presi in 3 partite su 7; quelli uguali del tetto 10 in 2 su 7; gli altri mai. È compatibile, ma non la dimostra.

## La telecamera

| Inclinazione | Un metro di tetto davanti ai piedi, su uno schermo alto 650 |
|---|---:|
| 19° | 17 px |
| **27° (oggi)** | **23 px** |
| 36° | 29 px |
| 44° | 35 px |

A 36° la profondità si legge un quarto meglio, e un tetto a 16 m resta nell'inquadratura.

**Il telefono dritto ha un problema suo.** Appena si atterra, alle svolte (tetti 3, 11, 12 e 13) il centro del tetto dopo è appena fuori dallo schermo. Su computer e telefono sdraiato si vede sempre. È un calcolo, non una prova: suppone che nessuno giri la vista a mano.

- **Ipotesi V1:** con 36° si lascia la direzione troppo presto meno spesso. *Smentita se* gli spuntoni presi saltando non calano, a parità di livello e di dispositivo.
- **Ipotesi V2:** in verticale, girarsi da sola verso il tetto dopo toglie le cadute alle svolte. *Smentita se* restano uguali.
- **Avversario banale:** un segno a terra dove si atterrerà. Se basta quello, la telecamera non serve toccarla.

La telecamera non fa parte delle regole del gioco: cambiarla non invalida le partite registrate. Manca però un dato: la pagina non registrava dove si guarda. **Aggiunto il 2026-12-31**, insieme a una prova a turni con due inclinazioni (`telecamera_001`, protocollo in docs/08, §7).

### Com'è andata la prova (2027-01-01)

Nove partite, dallo stesso computer. Chi ha giocato ha detto la sua **prima** di conoscere i numeri.

| | 27° | 36° |
|---|---:|---:|
| Metri oltre gli spuntoni, **la misura che decide** | 1,27 | 0,85 |
| Cadute e spuntoni a partita | 1,0 | 0,5 |
| Tempo | 42,5 s | 40,6 s |
| «Ho giocato meglio con», «preferisco» | | **36°** |

**La regola dà ragione a 27°,** 5,2 a 1, quattro coppie su quattro. Era la vista in uso, quindi non cambia niente. L'ipotesi V1 è smentita: da 36° gli spuntoni presi saltando non calano, sono 2 contro 0.

**Ma avevo scelto male la misura.** Più margine dagli spuntoni vuol dire atterrare più avanti, cioè più vicino al bordo opposto: chi vede bene può saltare **quanto basta**. Da 36° la persona ha lasciato meno margine, è caduta la metà delle volte, è stata più veloce e si è trovata meglio. Il margine dice come si salta, non se si salta bene. In più il verdetto è fragile: metà del vantaggio nasce dal solo tetto 3, e senza quello non ci sarebbe.

Non cambio la regola dopo aver visto i risultati. Ne nasce un'ipotesi nuova:

- **Ipotesi V5:** da 36° si finisce prima e si cade meno. *Smentita se*, in una prova nuova decisa dal tempo a partita, 36° non vince 5 a 1. Le nove partite di oggi non contano: è da lì che viene.
- **I nostri «perché» sono smentiti.** Era la quarta spiegazione registrata, e la quarta sbagliata: 39 a 1 contro. Prevediamo discretamente che cosa succede, non il motivo. Da oggi davanti a un difetto se ne scrivono due diverse, e decide una prova.
- **Lezione per il metodo:** prima di sigillare una misura, chiedersi se chi gioca *bene* la farebbe salire. Se può scendere anche giocando meglio, non decide.

## Il ritmo

Si salta ogni 1,6-2,0 secondi in media, ma da 0,9 a 6,5 tra un salto e l'altro. Nessun battito fisso spiega i salti meglio del caso: rimescolando gli intervalli si trova di meglio dal 10 al 94% delle volte. Quindi una musica messa sopra **questo** livello non può scandire i salti.

L'idea si può rovesciare: il personaggio corre a 6 m/s, quindi a 120 battiti al minuto **un battito sono 3 metri**, e un salto pieno dura un battito e mezzo. Se tetti, vuoti e piattaforme mobili si misurano in battiti, il momento giusto per saltare cade a tempo. Il livello diventa uno spartito.

- **Ipotesi M1:** su un livello costruito a battiti, con la musica a tempo si salta più vicino al battito che con la stessa musica spostata di mezzo battito. *Smentita se* la coerenza è uguale nei due casi. Lo strumento c'è già: è lo stesso conto di qui sopra.
- **Rischio:** chi si ferma o cade esce dal tempo. La musica deve poterlo aspettare, o ripartire dal battito seguente; altrimenti punisce due volte.

**Che cosa sa fare Cymatica oggi.** Nasce per unire musica e azione, ma compone brani finiti di 69-81 secondi, con quattro coppie di tempi (da 112/132 a 132/150) e un cambio a metà. Non riceve ancora una lista di momenti da sottolineare. Per la prima prova basta un battito semplice, senza Cymatica.

## Un errore mio, utile al metodo

Il diario dei salti diceva che sul tetto 3 si era mirato 43° e 40° fuori. L'ho raccontato come «direzione sbagliata». Era falso: erano salti dritti sopra gli spuntoni, e lo strumento misurava l'angolo verso il tetto dopo. Corretto, con una prova. Quei due numeri avrebbero falsato la taratura del giocatore simulato. La mira vera, su 107 salti tra tetti, ha una dispersione di 5° e non sbaglia mai più di 15.

## Limiti

Una persona, un dispositivo, due livelli quasi uguali. Le quattro frenate anticipate sono poche: sono un'ipotesi con un meccanismo chiaro, non una legge.
