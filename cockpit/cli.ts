/**
 * La plancia dello studio: che cosa succede adesso, a che punto è la strada, tutto il materiale, e i comandi per fermare,
 * riprendere e parlare con la squadra (ADR-041).
 *
 * Uso: `npm run plancia [-- --lan] [--port 4600] [--no-images]`. Con `--lan` si apre anche dal telefono, sulla rete di casa.
 *      `npm run plancia -- --snapshot <cartella>` ne salva una copia da guardare altrove.
 * Ctrl+C mette in pausa il lavoro e chiude; alla riapertura riparte da solo. Se in pausa lo hai messo tu, aspetta te.
 */
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { onPause } from '../method/pause.ts';
import { openCockpit } from './src/server.ts';
import { takeSnapshot } from './src/snapshot.ts';

const { values } = parseArgs({ options: { lan: { type: 'boolean', default: false }, port: { type: 'string', default: '4600' }, snapshot: { type: 'string' }, 'no-images': { type: 'boolean', default: false } } });
const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const folders: string[] = JSON.parse(readFileSync(join(root, 'method.projects.json'), 'utf8'));

if (values.snapshot) {
  const { files, left_out } = await takeSnapshot(root, folders, resolve(values.snapshot));
  console.log(`Istantanea in ${values.snapshot}: ${files.length} file.${left_out.length > 0 ? ` Troppo grandi, restano fuori: ${left_out.join(', ')}.` : ''}`);
} else {
  const cockpit = await openCockpit({ root, folders, port: Number(values.port), lan: values.lan, studio: values['no-images'] ? ['--no-images'] : [] })
    .catch((error: NodeJS.ErrnoException) => { console.error(error.code === 'EADDRINUSE' ? `La porta ${values.port} è occupata: la plancia è già aperta, oppure scegline un'altra con --port.` : error.message); process.exit(2); });
  console.log(`Plancia: http://localhost:${cockpit.port}`);
  if (values.lan) for (const address of cockpit.addresses) console.log(`Dal telefono, sulla rete di casa: http://${address}:${cockpit.port}/?chiave=${cockpit.key}`);
  cockpit.supervisor.recover();
  let closing = false;
  onPause(() => {
    if (closing) process.exit(3);
    closing = true;
    console.log('Metto in pausa e chiudo…');
    void cockpit.close().then(() => process.exit(0));
  });
}
