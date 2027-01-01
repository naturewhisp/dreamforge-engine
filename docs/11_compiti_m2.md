# 11. I compiti fissi di M2

Trenta compiti uguali per tutti: modelli locali, prompt, skill, e più avanti la squadra. Senza una lista fissa chi lavora potrebbe scegliersi compiti facili (specifica, §10).

## Come nasce un compito

Si parte da un livello **buono** e lo si guasta in un modo preciso. Così una soluzione esiste di sicuro: è il livello di prima. Chi lavora riceve il livello guasto e lo scopo, mai com'era.

| Specie | Che cosa si è fatto | Aspetto |
|---|---|---|
| non si finisce | un vuoto di 7,5 metri in mezzo al percorso | difficoltà |
| vicolo cieco | una deviazione tre metri più in basso, da cui non si risale | deviazioni |
| difetto | una fila di spuntoni sollevata da terra di 90 cm | geometria |
| troppo facile, troppo difficile | vuoti accorciati, o allungati | difficoltà |
| monotono | passaggi tutti uguali | varietà |
| troppo corto | metà percorso | ritmo |
| senza premi | nessuna deviazione | deviazioni |
| non si vede | una scala a zigzag: la meta dopo resta alle spalle | leggibilità |

Ogni compito, appena nato, passa un esame: il guasto si vede, **chi non fa niente non passa**, la soluzione nota passa. Altrimenti si scarta.

## I tre gruppi

| Gruppo | Compiti | Dove sta | Chi lo vede |
|---|---:|---|---|
| `train` | 10 | `benchmarks/tasks/train.json` | tutti: si studia qui |
| `validation` | 10 | `benchmarks/tasks/validation.json` | chi confronta; agli agenti solo i totali |
| `holdout` | 10 | **fuori dal repository** | nessuno: solo i totali, e ogni uso lascia traccia |

Ogni gruppo ha due concept suoi. L'esame finale nasce sul computer di casa, da un seme che non si stampa e non si salva; nel repository va solo la sua impronta, così si sa se qualcuno lo cambia.

## Comandi

```text
npm run tasks -- run validation --solver regole --seeds 5
npm run tasks -- check validation
npm run tasks -- holdout C:\DreamForge\esame
npm run tasks -- exam C:\DreamForge\esame --because "scelta del modello"
```

Chi lavora ha **quattro tentativi** per compito e, dopo ogni rifiuto, sa il motivo. Giudicano le stesse regole del kernel (`Q1`-`Q4`), con una perdita ammessa di 0,10 per aspetto.

## Da battere

| `regole`, cinque semi | `train` | `validation` |
|---|---:|---:|
| **Recuperato in media** | **0,31** | **0,24** |
| Accettati | 78% | 72% |
| non si finisce | 0,00 | 0,00 |
| difetto | 0,90 | 0,72 |
| troppo facile | 0,08 | 0,07 |
| monotono | 0,02 | 0,06 |
| senza premi | 0,50 | 0,32 |
| vicolo cieco | 0,20 | 0,40 |
| troppo difficile | 0,29 | 0,05 |
| troppo corto | 0,12 | 0,05 |
| non si vede | 0,11 | 0,03 |

`fermo`, chi non fa niente, prende zero ovunque.

`regole` è il progettista senza AI. Sul difetto **bara senza volerlo:** non legge il livello, lo ricostruisce dal progetto compatto, quindi un oggetto fuori posto torna a posto da solo. Dove c'è da capire, invece, recupera quasi niente: è lo spazio di un modello.

## Che cosa si misura

- **Recuperato**, la misura che decide: quanto del voto perso con il guasto è tornato. Zero è stare fermi, uno è la soluzione nota.
- **Accettato** non decide: basta un miglioramento minimo, e il progettista senza AI ci arriva quasi sempre. Anche l'obiettivo di M3, «almeno 70% accettati», va quindi letto insieme al recuperato.
- **Applicabile al primo colpo**: il delta rispetta lo schema e si riferisce a oggetti che esistono.

## Come si sceglie il modello

Scritto il 2027-01-01, prima di averne provato uno.

1. Ogni candidato fa `validation` con cinque semi: 50 lavori, gli stessi per tutti.
2. **Ammesso** se almeno l'80% delle prime risposte è un delta che si può applicare (roadmap, M2).
3. **Serve** se recupera più voto di `regole`, e il vantaggio supera due volte il suo errore, calcolato sui dieci compiti e non sui 50 lavori: cinque semi dello stesso compito non sono cinque compiti.
4. Tra due che servono vince chi recupera di più; se la differenza sta sotto la stessa soglia, il più leggero.
5. Solo il vincitore fa l'esame, **una volta**. Se lì va peggio oltre la soglia, la scelta non vale e si cerca perché.

Se nessuno batte `regole`, si rivedono prompt e dimensione dei compiti prima di cambiare modello.

## Limiti

- I livelli buoni li ha fatti il progettista senza AI: buoni per il voto, non per chi gioca.
- Un guasto solo per compito. I livelli veri ne hanno parecchi insieme.
- Dieci compiti distinguono solo differenze grandi.
- Chi lavora qui è l'Architect. Director e Critic hanno bisogno di prove loro.
