/** Apre la memoria dello studio: i progetti elencati in `knowledge/projects.json`, se ci sono sul disco. */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Library, type Concepts } from './search.ts';
import { markdownFiles, readFolder, type Section } from './sections.ts';

const here = (file: string): string => fileURLToPath(new URL(file, import.meta.url));

export function openLibrary(): { library: Library; sections: Section[]; missing: string[] } {
  const projects = JSON.parse(readFileSync(here('projects.json'), 'utf8')) as Record<string, string>;
  const concepts = JSON.parse(readFileSync(here('concepts.json'), 'utf8')) as Concepts;
  const folders = Object.entries(projects).map(([name, folder]) => ({ name, folder: here(folder) }));
  const sections = folders.filter(({ folder }) => existsSync(folder)).flatMap(({ name, folder }) => readFolder(name, folder));
  return { library: new Library(sections, concepts), sections, missing: folders.filter(({ folder }) => !existsSync(folder)).map(({ name }) => name) };
}

/** Come `openLibrary`, ma riapre i documenti solo quando qualcuno li ha cambiati. */
export function freshLibrary(): () => ReturnType<typeof openLibrary> {
  let [stamp, open]: [string, ReturnType<typeof openLibrary> | null] = ['', null];
  return () => {
    const now = Object.values(JSON.parse(readFileSync(here('projects.json'), 'utf8')) as Record<string, string>).map(here).filter(existsSync).flatMap(markdownFiles).map((file) => `${file}${statSync(file).mtimeMs}`).join();
    if (!open || now !== stamp) [stamp, open] = [now, openLibrary()];
    return open;
  };
}
