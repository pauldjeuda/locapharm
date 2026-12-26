import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { FetchHttp } from '../system/fetch-http';
import { fx } from '../testing/fixtures';
import { NodeSqlDb } from '../testing/node-sql-db';
import { DataService } from './data.service';
import { DbService } from './db.service';
import { migrate } from './migrations';
import { Repo } from './repo';
import { SqlJsDb } from './sqljs-db';

describe('DbService', () => {
  it('base reconstruite : les favoris lisibles sont gardés', async () => {
    const db = new NodeSqlDb();
    await migrate(db);
    vi.spyOn(SqlJsDb, 'open').mockResolvedValue(db as unknown as SqlJsDb);
    const dbs = TestBed.inject(DbService);
    const repo = await dbs.repo();
    await repo.addFavorite(fx('FAV'), 5);
    await repo.kvSet('manifest', 'illisible');
    const after = await dbs.rebuild();
    expect((await after.listFavorites()).map((f) => [f.lpId, f.addedMs])).toEqual([[fx('FAV').lpId, 5]]);
    expect(await after.kvGet('manifest')).toBeNull();
  });
  it('ouverture ratée une fois : un second essai est possible', async () => {
    const db = new NodeSqlDb();
    vi.spyOn(SqlJsDb, 'open')
      .mockRejectedValueOnce(new Error('occupée'))
      .mockResolvedValue(db as unknown as SqlJsDb);
    const dbs = TestBed.inject(DbService);
    await expect(dbs.repo()).rejects.toThrow('occupée');
    expect(await dbs.repo()).toBeInstanceOf(Repo);
  });
  it('base totalement inaccessible : l’application le signale au lieu de rester sur un chargement sans fin', async () => {
    vi.spyOn(SqlJsDb, 'open').mockRejectedValue(new Error('illisible'));
    vi.spyOn(FetchHttp.prototype, 'getText').mockRejectedValue(new Error('absent'));
    const data = TestBed.inject(DataService);
    await expect(data.init()).rejects.toThrow();
    expect(data.ready()).toBe(true);
    expect(data.lastError()?.code).toBe('STORAGE');
    await expect(data.refresh(true)).resolves.toBe(false);
  });
});
