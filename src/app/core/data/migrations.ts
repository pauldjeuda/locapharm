import type { SqlDb } from './sql-db';

export interface Migration {
  version: number;
  sql: string;
}

/** Migrations numérotées, jamais modifiées après publication : on en ajoute une nouvelle. */
export const MIGRATIONS: readonly Migration[] = [
  {
    version: 1,
    sql: `
CREATE TABLE pharmacy (lp_id TEXT PRIMARY KEY, name TEXT NOT NULL, name_norm TEXT NOT NULL,
  lat REAL NOT NULL, lon REAL NOT NULL, city TEXT NOT NULL, quartier TEXT, landmark TEXT,
  phones TEXT NOT NULL, opening_hours TEXT, bank TEXT, verified_at TEXT, closed INTEGER DEFAULT 0, payload TEXT NOT NULL);
CREATE INDEX ix_pharmacy_city ON pharmacy(city);
CREATE INDEX ix_pharmacy_name ON pharmacy(name_norm);
CREATE TABLE coverage (id TEXT PRIMARY KEY, city TEXT NOT NULL, start_ms INTEGER NOT NULL,
  end_ms INTEGER NOT NULL, source TEXT NOT NULL);
CREATE INDEX ix_coverage ON coverage(city, start_ms, end_ms);
CREATE TABLE duty (coverage_id TEXT NOT NULL REFERENCES coverage(id) ON DELETE CASCADE,
  lp_id TEXT NOT NULL, PRIMARY KEY (coverage_id, lp_id));
CREATE TABLE favorite (lp_id TEXT PRIMARY KEY, snapshot TEXT NOT NULL, added_ms INTEGER NOT NULL);
CREATE TABLE recent_search (query TEXT PRIMARY KEY, at_ms INTEGER NOT NULL);
CREATE TABLE kv (k TEXT PRIMARY KEY, v TEXT NOT NULL);`,
  },
];

export const LATEST_VERSION = MIGRATIONS[MIGRATIONS.length - 1]?.version ?? 0;

export async function currentVersion(db: SqlDb): Promise<number> {
  const rows = await db.all<{ user_version: number }>('PRAGMA user_version');
  return Number(rows[0]?.user_version ?? 0);
}

/** Applique, dans l'ordre et chacune dans une transaction, les migrations manquantes. */
export async function migrate(db: SqlDb, migrations: readonly Migration[] = MIGRATIONS): Promise<number> {
  let v = await currentVersion(db);
  for (const m of [...migrations].sort((a, b) => a.version - b.version)) {
    if (m.version <= v) continue;
    await db.transaction(async (tx) => {
      for (const stmt of m.sql
        .split(';')
        .map((s) => s.trim())
        .filter(Boolean))
        await tx.exec(stmt);
      await tx.exec(`PRAGMA user_version = ${m.version}`);
    });
    v = m.version;
  }
  return v;
}
