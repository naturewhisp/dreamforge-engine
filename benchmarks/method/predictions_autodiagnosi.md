# Autodiagnosi del metodo: previsioni sigillate

- **Scritte il** 2026-12-30, prima di eseguire le prove. Dopo il commit non si toccano.
- **Idea del responsabile:** «una sorta di autodiagnosi del metodo per ottimizzarlo mentre si usa».

**Come funziona, in breve.** Ogni strumento che giudica scommette contro la risposta banale; il suo capitale cresce quando ha ragione e cala quando sbaglia. A 20 volte la posta iniziale è convalidato; se è la risposta banale ad arrivare a 20, è smentito. Si può guardare a ogni nuovo dato senza aumentare gli errori.

| | Domanda | Previsione | Smentita se |
|---|---|---|---|
| D1 | Guardando dopo ogni partita, quante volte si crede a uno strumento inutile? | con la statistica solita (5%) circa una volta su quattro in 60 partite; con le scommesse meno di una su venti | le scommesse superano una su venti |
| D2 | Quante partite servono per riconoscere un giocatore simulato bravo, e uno che indica posti sbagliati? | circa 10-15 il bravo, 5-10 quello sbagliato | più di 40 |
| D3 | Uno strumento buono che peggiora: ce ne si accorge? | contando tutta la storia servono più partite di quelle buone già viste; ripartendo quando conviene, circa 10-15 | la ripartenza non è almeno due volte più rapida |
| D4 | Una gara continua tra regola attuale e sfidante migliora il metodo mentre si usa? | meglio che non cambiare mai, e meglio che cambiare dopo cinque partenze favorevoli; con sfidanti quasi sempre peggiori, cambiare in fretta fa danni | cambiare in fretta rende di più |
| D5 | Che cosa dirà sui dati veri di oggi? | giocatore simulato: smentito su dove si cade. Voto automatico e previsioni del modello: in prova, servono altri 5-10 livelli. `Q3` più tollerante: in prova, altre 10-15 partenze | uno di questi tre esiti è diverso |
