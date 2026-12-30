/**
 * La memoria dello studio dalla riga di comando.
 * Uso: `npm run knowledge -- "domanda"`, `npm run knowledge -- read <indirizzo> [pagina]`,
 * `npm run knowledge -- outline <prefisso>`, `npm run knowledge -- concepts`.
 */
import { openLibrary } from './library.ts';
import { describeHit, describeOverview, describePage } from './text.ts';

const [command = '', ...rest] = process.argv.slice(2);
const { library, missing } = openLibrary();
if (command === '') {
  console.error('serve una domanda, oppure: read <indirizzo>, outline <prefisso>, concepts');
  process.exit(2);
} else if (command === 'read') {
  const found = library.read(rest[0] ?? '', Number(rest[1] ?? 1));
  if (!found) { console.error(`indirizzo sconosciuto: ${rest[0] ?? ''}`); process.exit(1); }
  console.log(describePage(found));
} else if (command === 'outline') for (const { id, title, words } of library.outline(rest[0] ?? '')) console.log(`${id} · ${title} · ${words} parole`);
else if (command === 'concepts') console.log(describeOverview(library.overview(), missing));
else console.log(library.search({ text: [command, ...rest].join(' ') }).map(describeHit).join('\n\n') || 'Nessun risultato.');
