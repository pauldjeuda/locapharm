import { CapacitorSQLite, SQLiteConnection, type SQLiteDBConnection } from '@capacitor-community/sqlite';
import type { SqlDb } from './sql-db';

const NAME = 'locapharm';

/** Base SQLite native (Android, iOS) via @capacitor-community/sqlite. À valider sur appareil. */
export class CapacitorSqlDb implements SqlDb {
  private depth = 0;
  private constructor(private readonly conn: SQLiteDBConnection) {}

  static async open(): Promise<CapacitorSqlDb> {
    const sqlite = new SQLiteConnection(CapacitorSQLite);
    const exists = (await sqlite.isConnection(NAME, false)).result;
    const conn = exists
      ? await sqlite.retrieveConnection(NAME, false)
      : await sqlite.createConnection(NAME, false, 'no-encryption', 1, false);
    await conn.open();
    await conn.execute('PRAGMA foreign_keys = ON;', false);
    return new CapacitorSqlDb(conn);
  }

  async exec(sql: string): Promise<void> {
    await this.conn.execute(sql.endsWith(';') ? sql : `${sql};`, false);
  }
  async run(sql: string, params: readonly (string | number | null)[] = []): Promise<void> {
    await this.conn.run(sql, [...params], false);
  }
  async all<T>(sql: string, params: readonly (string | number | null)[] = []): Promise<T[]> {
    const res = await this.conn.query(sql, [...params]);
    return (res.values ?? []) as T[];
  }
  async transaction<T>(fn: (tx: SqlDb) => Promise<T>): Promise<T> {
    if (this.depth > 0) return fn(this);
    await this.conn.execute('BEGIN TRANSACTION;', false);
    this.depth++;
    try {
      const r = await fn(this);
      await this.conn.execute('COMMIT;', false);
      return r;
    } catch (e) {
      await this.conn.execute('ROLLBACK;', false);
      throw e;
    } finally {
      this.depth--;
    }
  }
}
