import { Injectable } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { CapacitorSqlDb } from './capacitor-db';
import { migrate } from './migrations';
import { Repo } from './repo';
import type { SqlDb } from './sql-db';
import { SqlJsDb } from './sqljs-db';

const TABLES = ['duty', 'coverage', 'pharmacy', 'favorite', 'recent_search', 'kv'];

@Injectable({ providedIn: 'root' })
export class DbService {
  private repoPromise: Promise<Repo> | undefined;

  repo(): Promise<Repo> {
    this.repoPromise ??= this.open().catch((e: unknown) => {
      this.repoPromise = undefined; // un nouvel essai reste possible
      throw e;
    });
    return this.repoPromise;
  }

  private async open(): Promise<Repo> {
    const db: SqlDb = Capacitor.isNativePlatform() ? await CapacitorSqlDb.open() : await SqlJsDb.open('assets/sql/');
    await migrate(db);
    return new Repo(db);
  }

  /** Base corrompue : tout est supprimé puis recréé ; les données reviennent du jeu embarqué, les favoris lisibles sont gardés. */
  async rebuild(): Promise<Repo> {
    const repo = await this.repo();
    const db = repo.db_();
    const favorites = await repo.listFavorites().catch(() => []);
    for (const t of TABLES) await db.exec(`DROP TABLE IF EXISTS ${t}`);
    await db.exec('PRAGMA user_version = 0');
    await migrate(db);
    for (const f of favorites) await repo.addFavorite(f.snapshot, f.addedMs);
    return repo;
  }
}
