/** Costruisce la pagina del gioco in `dist/rooftops/`. Uso: `npm run build:game`. */
import { copyFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const path = (relative: string) => fileURLToPath(new URL(relative, import.meta.url));
const out = path('../dist/rooftops/');
mkdirSync(out, { recursive: true });
await build({ entryPoints: [path('../engine-core/web/app/main.ts')], outfile: `${out}game.js`, bundle: true, minify: true, format: 'esm', target: 'es2022', legalComments: 'none' });
copyFileSync(path('../engine-core/web/app/index.html'), `${out}index.html`);
console.log(`Pagina pronta: ${out}index.html`);
