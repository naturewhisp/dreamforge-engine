# Ricerca 007: giochi più complessi, e un genere nuovo

- **Data:** 2026-12-31. **Autore:** Claude, nel ruolo di Ricercatore, su richiesta del responsabile del progetto.
- **Stato:** non normativa. Raccolta di riferimento. La scala che ne segue è nella [roadmap](../02_roadmap_implementazione_agent_native_graphics_engine.md), M8.
- **Domanda:** DreamForge dovrà gestire giochi molto più complessi. La sfida ultima sarebbe chiedergli di inventare un genere. Chi ci ha già provato, che cosa ha funzionato, e che cosa ci manca?
- **Quanto è stato letto:** come in [05](../05_ricerca_e_fonti.md), riassunti automatici del testo o estratti, mai gli articoli riga per riga.

## Risposta breve

**Una regola nuova si può inventare con un programma; un genere, nessuno l'ha ancora dimostrato.** Il caso riuscito è un gioco da tavolo, Yavalath, trovato facendo giocare il programma contro sé stesso [F60]. Nei videogiochi le macchine sanno costruire prototipi che partono, ma raramente giochi che si finiscono [F64].

Tre idee tornano in quasi tutte le fonti, e due le abbiamo già:

1. **Giudica chi gioca, non chi legge il codice.** Togliere il giocatore dal ciclo costa più che togliere qualsiasi memoria [F48].
2. **In un gioco che vale, la bravura conta.** Se il più forte non arriva davanti, la regola non serve a niente [F62].
3. **L'ultima parola è delle persone.** Ogni voto automatico, prima o poi, sbaglia gusto [F61, F62].

## Che cosa hanno provato gli altri

| Chi | Che cosa fa | Che cosa ne esce | Dove si ferma |
|---|---|---|---|
| Ludi, 2010 [F60] | incrocia regole di giochi da tavolo e le fa giocare a sé stesso | Yavalath, in commercio, tra i primi 100 astratti su 4.300 | solo giochi da tavolo; il filtro scarta il 98% dei candidati |
| GAVEL, 2024 [F61] | un modello linguistico modifica le regole, un punteggio sceglie | 62 varianti in zone che nessun gioco noto occupa, 29 accettabili | aggiunge regole che nessuno usa mai; per scegliere i migliori servono esperti |
| MORTAR, 2026 [F62] | inventa meccaniche e ci costruisce intorno un gioco | con 14 persone il voto indovina il preferito in 2 confronti su 3 | griglie viste dall'alto, senza animazioni; nel terzo confronto le persone preferiscono l'altro |
| CreativeGame, 2026 [F63] | scrive la meccanica prima del codice, e confronta ogni versione con un archivio di 774 | 71 famiglie di giochi per il browser | il voto di creatività lo dà un modello, che risponde quasi sempre 7 su 10 |
| Play2Code, 2026 [F48] | un agente gioca, un altro corregge | 66,8% dei requisiti contro 29,7% di chi genera e basta | le persone, come collaudatori, restano migliori a ogni giro |
| RSIGame, 2026 [F65] | prova, diagnostica, corregge, e tiene sempre la versione migliore | da 50 a 65 su 100; le prove riuscite addestrano poi un modello più piccolo | non misura originalità né coinvolgimento |
| PlayCraft, 2026 [F66] | cerca giochi in cui, giocando, si migliora | più miglioramento tra le prime e le ultime di dieci partite, ma non in tutti i giochi | nessuna persona ha giocato |
| CEGame-Bench, 2026 [F64] | misura giochi interi su cinque motori | solo il 16% arriva al finale | gli agenti passano a giocare al massimo il 13% dei passi |

**RSIGame è il più vicino a noi:** sviluppo, prova, versione migliore conservata, e ciò che si è imparato che finisce nel modello. È il nostro giorno e la nostra notte, con altri nomi.

## Che cosa ci manca

**1. Le regole stanno nel motore.** Salti, spuntoni e piattaforme sono scritti in `simulation.ts`. Per un altro genere bisogna oggi toccare il motore a mano. Le regole devono diventare parte del progetto, scritte dagli agenti e isolate dal resto.

**2. L'immaginazione è scritta a mano.** `jumper.ts` l'ho scritto io, gioco alla mano. C'è però una strada già percorsa: un modello linguistico **traduce le regole in un programma che simula il gioco**, e una ricerca ordinaria ci gioca sopra. Su dieci giochi, quattro mai visti, pareggia o batte in nove il modello che gioca da solo [F67]. È la stessa divisione del lavoro che abbiamo noi: l'LLM lento prepara, il giocatore veloce gioca. I modelli piccoli ci riescono ancora male: uno da 3 miliardi, addestrato apposta, passa dal 47% al 53% delle verifiche [F68]. **Attenzione:** erano giochi a turni, non d'azione.

**3. Non abbiamo una misura di «nuovo».** Il punteggio di oggi dice quanto un livello rispetta il concept. Per una regola servono altre tre domande:

| Domanda | Come si misura | Abbiamo già |
|---|---|---|
| La bravura conta? | i quattro giocatori, da perfetto a principiante, arrivano nell'ordine giusto | sì: P2 di ricerca 006 |
| La regola serve? | tolta la regola, si gioca in un altro modo; se no, è decorazione | no, ma basta rifare le partite senza |
| Esiste già? | ricerca tra i giochi noti, con la regola descritta senza nomi né grafica | no: è un compito del Ricercatore |

Nessuna delle tre dice se piace. Quella resta alle persone.

## Che cosa ne ricaviamo

- **Prima la regola, poi il gioco.** Si scrive in una frase che cosa cambia per chi gioca, prima di qualsiasi codice [F63]. Diventa il punto di partenza del Director.
- **Molti candidati piccoli, filtrati in fretta.** Ludi ne buttava 98 su 100 [F60]. Un prototipo di regola deve costare secondi: sagome, niente grafica, niente musica.
- **Una regola per volta.** Così si sa se è lei a funzionare.
- **Un voto di creatività dato da un modello non conta** finché non distingue i casi noti [F63], come ogni altro strumento del metodo.
- **Un genere non si dichiara.** Esiste quando altri giochi, diversi, stanno in piedi sulla stessa regola, e quando qualcun altro la riprende. La prima metà si può provare qui, la seconda no.

## Ipotesi da provare

- **G-A.** Sui nostri livelli, quanto la bravura separa i quattro giocatori va d'accordo con i voti delle persone. Si prova con ciò che c'è già. Quattro livelli sono pochi: serve a scartare l'idea, non a confermarla.
- **G-B.** Un modello locale da 12 GB sa scrivere l'immaginazione di un gioco d'azione semplice, se il verificatore gli dice dove sbaglia rispetto al motore. È la domanda che decide quanto il primo gradino può essere autonomo.
- **G-C.** Una regola inventata a tavolino e una inventata copiando da un campo lontano (cimatica, botanica, traffico) non valgono uguale: la seconda è più nuova [F37].

## Limiti

- Quasi tutte le fonti sono del 2026, molte non riviste da nessuno, e ognuna si misura con il proprio metro.
- Nessuna parla di giochi 3D d'azione con un modello locale. Il salto è nostro.
- Yavalath è uno, ed è di quindici anni fa: dice che si può, non quanto spesso.
- Ricerca breve, non sistematica.
