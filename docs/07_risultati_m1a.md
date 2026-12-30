# Risultati della milestone M1a: primo livello giocabile

**Data:** 2026-12-27
**Stato:** completata.

## 1. Che cosa c'è

- **"Tetti al tramonto"**, un livello 3D nel browser: corsa, salto, spuntoni, una piattaforma mobile, tre monete facoltative, un traguardo. Si gioca da telefono e da computer.
- **Un giocatore simulato** che dimostra che il livello si può finire e misura la difficoltà di ogni salto.
- **Un ciclo di miglioramento** che parte da una fila di piattaforme uguali e la trasforma, un passo alla volta.

**Che cosa non c'è:** agenti AI. Il livello è progettato da un programma con regole e scelte casuali (`agent-runtime/src/mock_designer.ts`). Servirà da termine di paragone: un agente vero dovrà fare meglio a parità di tentativi. Anche aspetto grafico, personaggio e suoni non sono opera del ciclo: li ha scritti chi sviluppa.

## 2. Quanto migliora

Concept di "Tetti al tramonto" (`examples/tetti-al-tramonto/concept.json`), seme 1, 320 tentativi in 9 minuti su 2 processori:

| Voto, rimisurato | Prima versione | A metà (tentativo 13) | Ultima (tentativo 258) |
|---|---:|---:|---:|
| Difficoltà rispetto al concept | 50 | 58 | 81 |
| Varietà | 0 | 55 | 100 |
| Ritmo | 24 | 28 | 63 |
| Deviazioni | 0 | 67 | 100 |
| Leggibilità | 100 | 100 | 100 |
| **Totale** | **34** | **60** | **89** |

Versioni accettate: 27. Scartate: 41 perché bloccate (scena scorretta o livello impossibile), 159 perché peggioravano un aspetto, 93 perché non davano un guadagno.

Nell'ultima versione la quota di tentativi riusciti scende da 1 nel primo salto a 0,5-0,6 negli ultimi: la curva voluta dal concept.

## 3. Che cosa abbiamo imparato

1. **Una sola lezione vale più di centinaia di tentativi.** Il primo progettista allargava i salti a piccoli passi. Sotto i 3,4 m la difficoltà non cambia, quindi il ciclo non vedeva mai un guadagno: nel giro con seme 1 la difficoltà restava a 0,53. Aggiunta la relazione misurata tra larghezza e difficoltà, è salita a oltre 0,8. È il tipo di conoscenza che il ciclo dream dovrà ricavare da solo.
2. **Il voto del ciclo è ottimistico.** Il ciclo ha chiuso a 0,913; rimisurato con altri errori simulati e più prove, il livello vale 0,887. I voti pubblicati sono sempre quelli rimisurati.
3. **Il ciclo si blocca su massimi locali.** Con regole identiche, i tre semi portati a termine hanno chiuso a 0,877, 0,880 e 0,913. Le partenze multiple entrano in M1b.
4. **I voti sono indicatori.** Nessuno misura se il livello diverte, se l'atmosfera funziona o se la telecamera aiuta. Servono partite vere.

## 4. Fin dove si arriva senza la workstation

Misure fatte nell'ambiente di sviluppo cloud: 2 processori, 7 GB di RAM, nessuna GPU.

| Parte | Qui | Sulla workstation |
|---|---|---|
| Motore, regole di gioco, verificatore, giocatore simulato | completo | uguale |
| Kernel, database, ripresa, ciclo di miglioramento (M1b) | completo | uguale |
| Immagini per il critic | sì, lente: 34-66 ms per una vista 512 x 512, 177 ms a 1280 x 720 | molto più veloci |
| Prova del gioco | sì, con browser automatico; fluidità vera da giudicare su un dispositivo reale | sì |
| Test su Windows e Linux | sì, con GitHub Actions | sì |
| Modello Gemma 4 12B | no: né GPU né RAM bastano, e i siti dei modelli non sono raggiungibili | sì, è il suo posto |
| Modello piccolo su processore | solo se si consente l'accesso a `huggingface.co`; lento, utile per provare i collegamenti e non la qualità | sì |
| Esecuzione autonoma di 8 ore | no: i processi si fermano poco dopo la fine di una risposta | sì |
| Misura della VRAM | no | sì |

**In sintesi:** qui si può sviluppare e provare tutto il sistema fino a M1b compresa, e scrivere il codice di M2 e M3. Per vedere gli agenti al lavoro serve la workstation.

## 5. Limiti noti

- Il giocatore simulato cammina solo su blocchi non ruotati, quindi per ora niente rampe nei livelli.
- Gli errori simulati sono una stima di quelli umani. Su telefono è probabile che sia più difficile di quanto misurato.
- Si possono trovare scorciatoie: i voti si riferiscono alla strada più veloce, non a quella pensata da chi progetta.
- La pagina pesa circa 5 MB, quasi tutti della libreria di fisica.

## 6. Riguardando la partita

Il 2026-12-28 la partita simulata è stata filmata e riguardata. Difetti trovati e corretti, ognuno con un test che lo segnalerebbe di nuovo:

| Difetto | Correzione | Test |
|---|---|---|
| Il giocatore simulato ignorava le monete: 0 su 3 | la partita da guardare è il **giro completo** (`tour`): 3 monete in 31,5 secondi, contro i 25,4 della strada breve | `game/published.test.ts` |
| Il finale mostrava subito il pannello | quattro secondi di festa, poi il pannello | `page.test.ts` |
| Pulsante "Suono" acceso illeggibile, contrasto 1,8 a 1 | testo scuro su giallo | `page.test.ts` |
| Una moneta raggiungibile solo perdendo una vita contava come raggiungibile (trovato correggendo il primo) | conta solo se si torna con i piedi per terra | `game/playtest.test.ts` |

I voti delle tre versioni pubblicate non cambiano. Il giocatore simulato conosce pochi modi di saltare: in 4 delle 28 versioni accettate non riesce a prendere tutte le monete in una sola partita, anche se le raggiunge una per una.
