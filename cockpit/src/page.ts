/** I file della pagina, pronti da servire o da salvare. Niente arriva da Internet: funziona anche senza rete. */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const web = (name: string) => fileURLToPath(new URL(`../web/${name}`, import.meta.url));

export async function pageFiles(): Promise<Record<string, Buffer>> {
  const { outputFiles } = await build({ entryPoints: [web('app.ts')], bundle: true, minify: true, format: 'esm', target: 'es2022', write: false, legalComments: 'none' });
  return {
    'index.html': readFileSync(web('index.html')), 'plancia.css': readFileSync(web('plancia.css')), 'app.js': Buffer.from(outputFiles[0]!.contents),
    'font.woff2': readFileSync(createRequire(import.meta.url).resolve('@fontsource-variable/familjen-grotesk/files/familjen-grotesk-latin-wght-normal.woff2')),
  };
}
