/** Il registro su disco. Scrive solo il kernel; ogni gruppo di eventi entra per intero o per niente. */
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import type { Level } from '@dreamforge/engine-web';
import type { EndReason, KernelEvent } from './state.ts';

export interface StoredEvent { seq: number; event: KernelEvent; active_ms: number }

export class Store {
  readonly db: DatabaseSync;

  constructor(path: string) {
    this.db = new DatabaseSync(path, { timeout: 5000 });
    try {
      this.db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL;');
      this.db.exec(readFileSync(new URL('schema.sql', import.meta.url), 'utf8'));
    } catch (error) {
      this.db.close();
      throw error;
    }
  }

  close(): void {
    this.db.close();
  }

  createRun(runId: string): void {
    this.db.prepare('INSERT INTO runs (run_id, kind, started_at) VALUES (?, ?, ?)').run(runId, 'mission', new Date().toISOString());
  }

  runs(): { run_id: string; end_reason: EndReason | null }[] {
    return this.db.prepare('SELECT run_id, end_reason FROM runs ORDER BY rowid').all() as { run_id: string; end_reason: EndReason | null }[];
  }

  append(runId: string, events: KernelEvent[], activeMs: number, levels: [hash: string, level: Level][] = []): void {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      for (const [hash, level] of levels) this.db.prepare('INSERT OR IGNORE INTO levels (state_hash, level_json) VALUES (?, ?)').run(hash, JSON.stringify(level));
      const insert = this.db.prepare('INSERT INTO events (run_id, type, payload_json, active_ms, created_at) VALUES (?, ?, ?, ?, ?)');
      for (const { type, ...payload } of events) {
        insert.run(runId, type, JSON.stringify(payload), Math.round(activeMs), new Date().toISOString());
        if (type === 'run_ended') this.db.prepare('UPDATE runs SET ended_at = ?, end_reason = ? WHERE run_id = ?').run(new Date().toISOString(), (payload as { reason: string }).reason, runId);
      }
      this.db.exec('COMMIT');
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }

  events(runId: string): StoredEvent[] {
    return this.db.prepare('SELECT seq, type, payload_json, active_ms FROM events WHERE run_id = ? ORDER BY seq').all(runId)
      .map(({ seq, type, payload_json, active_ms }) => ({ seq: Number(seq), event: { type, ...JSON.parse(String(payload_json)) } as KernelEvent, active_ms: Number(active_ms) }));
  }

  level(hash: string): Level {
    const row = this.db.prepare('SELECT level_json FROM levels WHERE state_hash = ?').get(hash);
    if (!row) throw new Error(`livello ${hash} assente dal registro`);
    return JSON.parse(String(row.level_json));
  }

  sizeMb(): number {
    const read = (name: string) => Number(Object.values(this.db.prepare(`PRAGMA ${name}`).get()!)[0]);
    return (read('page_count') * read('page_size')) / 1e6;
  }
}
