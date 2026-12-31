/**
 * Un lavoro lungo deve potersi fermare senza perdere niente, chiunque lo chieda: il terminale, il sistema che si spegne,
 * o il programma che lo ha avviato. Quest'ultimo manda un messaggio, perché su Windows i segnali tra programmi uccidono
 * e basta. Se chi lo ha avviato sparisce, ci si ferma lo stesso: un lavoro che nessuno può più fermare non deve restare.
 */
export function onPause(stop: () => void): void {
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK'] as const) process.on(signal, stop);
  if (!process.channel) return;
  process.on('message', (message) => { if (message === 'pausa') stop(); });
  process.on('disconnect', stop);
  // Ascoltare non deve tenere in vita un lavoro finito.
  process.channel.unref();
}
