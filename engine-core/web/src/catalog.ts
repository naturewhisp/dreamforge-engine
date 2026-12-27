import { readFileSync } from 'node:fs';
import { validateContract } from './schema.ts';
import type { ClassCatalog } from './types.ts';

const file = new URL('../../../contracts/class_catalog.json', import.meta.url);

function load(): ClassCatalog {
  const catalog: unknown = JSON.parse(readFileSync(file, 'utf8'));
  const errors = validateContract('class_catalog', catalog);
  if (errors.length > 0) throw new Error(`catalogo delle classi non valido: ${JSON.stringify(errors)}`);
  return catalog as ClassCatalog;
}

/** Dimensioni plausibili e appoggi ammessi per ogni classe di oggetti. */
export const CLASS_CATALOG: ClassCatalog = load();
