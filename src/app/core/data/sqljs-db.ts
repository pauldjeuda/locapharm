import type { Database, SqlJsStatic } from 'sql.js';
import type { SqlDb } from './sql-db';

const STORE_KEY = 'locapharm.db.v1';

const toB64 = (u: Uint8Array): string => {
  let s = '';
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
};
const fromB64 = (b: string): Uint8Array => Uint8Array.from(atob(b), (c) => c.charCodeAt(0));

/** Base SQLite pour le web (développement, e2e) : sql.js, persistée dans localStorage. */
export class SqlJsDb implements SqlDb {
  private depth = 0;
  private saveTimer: ReturnType<typeof setTimeout> | undefined;

  private constructor(private readonly db: Database) {
    db.run('PRAGMA foreign_keys = ON');
  }

  static async open(wasmDir: string): Promise<SqlJsDb> {
    const init = (await import('sql.js')).default as unknown as (cfg: {
      locateFile: (f: string) => string;
    }) => Promise<SqlJsStatic>;
    const SQL = await init({ locateFile: (f) => `${wasmDir}${f}` });
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(STORE_KEY);
    } catch {
      saved = null;
    }
    return new SqlJsDb(saved ? new SQL.Database(fromB64(saved)) : new SQL.Database());
  }

  private persist(): void {
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => {
      try {
        localStorage.setItem(STORE_KEY, toB64(this.db.export()));
      } catch {
        /* quota dépassé : la base reste en mémoire pour la session */
      }
    }, 300);
  }

  async exec(sql: string): Promise<void> {
    this.db.exec(sql);
    this.persist();
  }
  async run(sql: string, params: readonly (string | number | null)[] = []): Promise<void> {
    this.db.run(sql, params as (string | number | null)[]);
    this.persist();
  }
  async all<T>(sql: string, params: readonly (string | number | null)[] = []): Promise<T[]> {
    const stmt = this.db.prepare(sql);
    try {
      stmt.bind(params as (string | number | null)[]);
      const rows: T[] = [];
      while (stmt.step()) rows.push(stmt.getAsObject() as T);
      return rows;
    } finally {
      stmt.free();
    }
  }
  async transaction<T>(fn: (tx: SqlDb) => Promise<T>): Promise<T> {
    if (this.depth > 0) return fn(this);
    this.db.exec('BEGIN');
    this.depth++;
    try {
      const r = await fn(this);
      this.db.exec('COMMIT');
      this.persist();
      return r;
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    } finally {
      this.depth--;
    }
  }
}
