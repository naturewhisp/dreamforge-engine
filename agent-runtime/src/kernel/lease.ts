/**
 * Una cartella di lavoro ha un solo padrone. Due processi sullo stesso registro lo mescolano fino a renderlo
 * illeggibile: è successo in prova, senza nessun avviso (ADR-034).
 *
 * Il blocco è una transazione aperta su un file SQLite a parte: lo tiene il sistema operativo, quindi sparisce con il
 * processo, anche se è stato ucciso o se è mancata la corrente. Un file con dentro il numero del processo resterebbe lì.
 */
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export class Lease {
  private readonly db: DatabaseSync;

  private constructor(db: DatabaseSync) {
    this.db = db;
  }

  /** `null` se la cartella è già occupata. */
  static take(directory: string): Lease | null {
    const db = new DatabaseSync(join(directory, 'studio.lock'), { timeout: 0 });
    try {
      db.exec('BEGIN EXCLUSIVE');
      return new Lease(db);
    } catch (error) {
      db.close();
      if (/locked|busy/i.test(String(error))) return null;
      throw error;
    }
  }

  release(): void {
    this.db.close();
  }
}
