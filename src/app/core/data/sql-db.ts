/** Accès SQL minimal ; implémenté par le plugin natif, sql.js (web) et node:sqlite (tests). */
export interface SqlDb {
  exec(sql: string): Promise<void>;
  run(sql: string, params?: readonly (string | number | null)[]): Promise<void>;
  all<T = Record<string, unknown>>(sql: string, params?: readonly (string | number | null)[]): Promise<T[]>;
  /** Tout ou rien : toute exception annule la transaction. */
  transaction<T>(fn: (tx: SqlDb) => Promise<T>): Promise<T>;
}
