import type { CityId, Coverage, Duty, Pharmacy } from '../models/types';
import { normalize } from '../search/normalize';
import type { EmergencyNumber, HolidaysFile } from './parsers';
import type { SqlDb } from './sql-db';

export interface DataSet {
  pharmacies: Pharmacy[];
  coverages: Coverage[];
  duties: Duty[];
  holidays: HolidaysFile;
  emergency: EmergencyNumber[];
}

export interface Favorite {
  lpId: string;
  snapshot: Pharmacy;
  addedMs: number;
}

export const MAX_RECENT = 10;

interface PayloadRow {
  payload: string;
}

/** Dépôt SQLite : seul endroit où le SQL est écrit. Les favoris ne sont jamais touchés par une synchro. */
export class Repo {
  constructor(private readonly db: SqlDb) {}

  // --- clé / valeur ---
  async kvGet(k: string, db: SqlDb = this.db): Promise<string | null> {
    const rows = await db.all<{ v: string }>('SELECT v FROM kv WHERE k = ?', [k]);
    return rows[0]?.v ?? null;
  }
  async kvSet(k: string, v: string, db: SqlDb = this.db): Promise<void> {
    await db.run('INSERT INTO kv (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v', [k, v]);
  }

  // --- données (écrites par la synchro, dans une transaction fournie par l'appelant) ---
  async replaceCity(tx: SqlDb, city: CityId, pharmacies: readonly Pharmacy[]): Promise<void> {
    await tx.run('DELETE FROM pharmacy WHERE city = ?', [city]);
    for (const p of pharmacies) {
      await tx.run(
        `INSERT INTO pharmacy (lp_id, name, name_norm, lat, lon, city, quartier, landmark, phones, opening_hours, bank, verified_at, closed, payload)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        [
          p.lpId,
          p.name,
          normalize(p.name),
          p.lat,
          p.lon,
          p.city,
          p.quartier ?? null,
          p.landmark ?? null,
          JSON.stringify(p.phones),
          p.openingHours ?? null,
          p.bank ?? null,
          p.verifiedAt ?? null,
          p.closedPermanently ? 1 : 0,
          JSON.stringify(p),
        ],
      );
    }
  }

  async replaceDuty(tx: SqlDb, coverages: readonly Coverage[], duties: readonly Duty[]): Promise<void> {
    await tx.run('DELETE FROM duty');
    await tx.run('DELETE FROM coverage');
    for (const c of coverages) {
      await tx.run('INSERT INTO coverage (id, city, start_ms, end_ms, source) VALUES (?,?,?,?,?)', [
        c.id,
        c.city,
        Date.parse(c.start),
        Date.parse(c.end),
        JSON.stringify({ start: c.start, end: c.end, source: c.source }),
      ]);
    }
    for (const d of duties)
      await tx.run('INSERT OR IGNORE INTO duty (coverage_id, lp_id) VALUES (?,?)', [d.coverageId, d.lpId]);
  }

  async loadDataSet(): Promise<DataSet> {
    const pharmacies = (await this.db.all<PayloadRow>('SELECT payload FROM pharmacy ORDER BY lp_id')).map(
      (r) => JSON.parse(r.payload) as Pharmacy,
    );
    const coverages = (
      await this.db.all<{ id: string; city: CityId; source: string }>('SELECT id, city, source FROM coverage')
    ).map((r) => {
      const s = JSON.parse(r.source) as Pick<Coverage, 'start' | 'end' | 'source'>;
      return { id: r.id, city: r.city, ...s };
    });
    const duties = (
      await this.db.all<{ coverage_id: string; lp_id: string }>('SELECT coverage_id, lp_id FROM duty')
    ).map((r) => ({
      coverageId: r.coverage_id,
      lpId: r.lp_id,
    }));
    const holidays = JSON.parse((await this.kvGet('holidays')) ?? '{"years":{}}') as HolidaysFile;
    const emergency = JSON.parse((await this.kvGet('emergency')) ?? '[]') as EmergencyNumber[];
    return { pharmacies, coverages, duties, holidays, emergency };
  }

  async getPharmacy(lpId: string): Promise<Pharmacy | null> {
    const rows = await this.db.all<PayloadRow>('SELECT payload FROM pharmacy WHERE lp_id = ?', [lpId]);
    return rows[0] ? (JSON.parse(rows[0].payload) as Pharmacy) : null;
  }

  async countPharmacies(): Promise<number> {
    return Number((await this.db.all<{ n: number }>('SELECT COUNT(*) AS n FROM pharmacy'))[0]?.n ?? 0);
  }

  // --- favoris ---
  async addFavorite(p: Pharmacy, nowMs: number): Promise<void> {
    await this.db.run('INSERT OR REPLACE INTO favorite (lp_id, snapshot, added_ms) VALUES (?,?,?)', [
      p.lpId,
      JSON.stringify(p),
      nowMs,
    ]);
  }
  async removeFavorite(lpId: string): Promise<void> {
    await this.db.run('DELETE FROM favorite WHERE lp_id = ?', [lpId]);
  }
  async listFavorites(): Promise<Favorite[]> {
    const rows = await this.db.all<{ lp_id: string; snapshot: string; added_ms: number }>(
      'SELECT lp_id, snapshot, added_ms FROM favorite ORDER BY added_ms DESC',
    );
    return rows.map((r) => ({
      lpId: r.lp_id,
      snapshot: JSON.parse(r.snapshot) as Pharmacy,
      addedMs: Number(r.added_ms),
    }));
  }

  // --- recherches récentes ---
  async addRecent(query: string, nowMs: number): Promise<void> {
    const q = query.trim();
    if (!q) return;
    await this.db.transaction(async (tx) => {
      await tx.run(
        'INSERT INTO recent_search (query, at_ms) VALUES (?,?) ON CONFLICT(query) DO UPDATE SET at_ms = excluded.at_ms',
        [q, nowMs],
      );
      await tx.run(
        'DELETE FROM recent_search WHERE query NOT IN (SELECT query FROM recent_search ORDER BY at_ms DESC LIMIT ?)',
        [MAX_RECENT],
      );
    });
  }
  async listRecent(): Promise<string[]> {
    return (await this.db.all<{ query: string }>('SELECT query FROM recent_search ORDER BY at_ms DESC')).map(
      (r) => r.query,
    );
  }
  async clearRecent(): Promise<void> {
    await this.db.run('DELETE FROM recent_search');
  }

  /** « Vider le cache » : données de pharmacies et gardes ; favoris et réglages conservés. */
  async clearCache(): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx.run('DELETE FROM duty');
      await tx.run('DELETE FROM coverage');
      await tx.run('DELETE FROM pharmacy');
      await tx.run("DELETE FROM kv WHERE k IN ('etag','manifest','files','lastCheck','holidays','emergency')");
    });
  }

  db_(): SqlDb {
    return this.db;
  }
}
