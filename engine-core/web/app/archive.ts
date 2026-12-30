/**
 * L'archivio della pagina, quando chi la ospita ne offre uno (`claude.use('db')`). Aperta da un file, o da chi
 * non può scrivere, la pagina funziona uguale: resta il riepilogo da copiare.
 */
import { archiveDocuments, type ArchivedPlay } from '../src/game/play_archive.ts';

interface Database { doc(path: string): { set(data: object): Promise<void> } }
export type SavePlay = (play: ArchivedPlay) => Promise<boolean>;

const wait = (ms: number) => new Promise((done) => { setTimeout(done, ms); });

/** `null` se non c'è un archivio. Può rispondere dopo un minuto: non va aspettato per cominciare. */
export async function openArchive(): Promise<SavePlay | null> {
  const { claude } = globalThis as { claude?: { use?: (name: string) => Promise<Database | null> } };
  const db = await claude?.use?.('db').catch(() => null);
  if (!db) return null;
  return async (play) => {
    try {
      for (const { path, data } of archiveDocuments(play)) {
        const write = () => db.doc(path).set(data);
        // `unavailable` è passeggero: si riprova una volta sola. Gli altri rifiuti non cambiano riprovando.
        await write().catch(async (error: { code?: string }) => {
          if (error?.code !== 'unavailable') throw error;
          await wait(500 + Math.random() * 1000);
          await write();
        });
      }
      return true;
    } catch {
      return false;
    }
  };
}
