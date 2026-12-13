// Adaptateur de test : vrai SQLite en mémoire (node:sqlite). Jamais importé par l'application.
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import type { SqlDb } from '../data/sql-db';

export class NodeSqlDb implements SqlDb {
  private depth = 0;
  constructor(readonly raw: DatabaseSync = new DatabaseSync(':memory:')) {
    raw.exec('PRAGMA foreign_keys = ON');
  }
  async exec(sql: string): Promise<void> {
    this.raw.exec(sql);
  }
  async run(sql: string, params: readonly (string | number | null)[] = []): Promise<void> {
    this.raw.prepare(sql).run(...(params as SQLInputValue[]));
  }
  async all<T>(sql: string, params: readonly (string | number | null)[] = []): Promise<T[]> {
    return this.raw.prepare(sql).all(...(params as SQLInputValue[])) as T[];
  }
  async transaction<T>(fn: (tx: SqlDb) => Promise<T>): Promise<T> {
    if (this.depth > 0) return fn(this);
    this.raw.exec('BEGIN');
    this.depth++;
    try {
      const r = await fn(this);
      this.raw.exec('COMMIT');
      return r;
    } catch (e) {
      this.raw.exec('ROLLBACK');
      throw e;
    } finally {
      this.depth--;
    }
  }
}
