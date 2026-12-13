import { describe, expect, it } from 'vitest';
import { NodeSqlDb } from '../testing/node-sql-db';
import { fx, fxCoverage, fxDuty } from '../testing/fixtures';
import { LATEST_VERSION, MIGRATIONS, currentVersion, migrate } from './migrations';
import { Repo } from './repo';

const fresh = async (): Promise<{ db: NodeSqlDb; repo: Repo }> => {
  const db = new NodeSqlDb();
  await migrate(db);
  return { db, repo: new Repo(db) };
};

describe('migrations', () => {
  it('base vide → dernière version', async () => {
    const db = new NodeSqlDb();
    expect(await currentVersion(db)).toBe(0);
    expect(await migrate(db)).toBe(LATEST_VERSION);
    expect(await currentVersion(db)).toBe(LATEST_VERSION);
    const tables = (await db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type='table'")).map(
      (t) => t.name,
    );
    for (const t of ['pharmacy', 'coverage', 'duty', 'favorite', 'recent_search', 'kv']) expect(tables).toContain(t);
  });
  it('idempotente', async () => {
    const { db } = await fresh();
    expect(await migrate(db)).toBe(LATEST_VERSION);
  });
  it('depuis chaque ancienne version : les favoris survivent', async () => {
    const future = [...MIGRATIONS, { version: LATEST_VERSION + 1, sql: 'ALTER TABLE favorite ADD COLUMN note TEXT' }];
    for (const from of MIGRATIONS.map((m) => m.version)) {
      const db = new NodeSqlDb();
      await migrate(
        db,
        MIGRATIONS.filter((m) => m.version <= from),
      );
      const p = fx('FAV');
      await new Repo(db).addFavorite(p, 1);
      expect(await migrate(db, future)).toBe(LATEST_VERSION + 1);
      expect((await new Repo(db).listFavorites())[0]?.snapshot.name).toBe(p.name);
    }
  });
  it('une migration qui échoue est annulée entièrement', async () => {
    const { db } = await fresh();
    const broken = [
      ...MIGRATIONS,
      { version: 99, sql: 'ALTER TABLE favorite ADD COLUMN x TEXT; ALTER TABLE nope ADD COLUMN y TEXT' },
    ];
    await expect(migrate(db, broken)).rejects.toThrow();
    expect(await currentVersion(db)).toBe(LATEST_VERSION);
    const cols = (await db.all<{ name: string }>('PRAGMA table_info(favorite)')).map((c) => c.name);
    expect(cols).not.toContain('x');
  });
});

describe('Repo', () => {
  it('stocke et relit pharmacies, gardes, fériés', async () => {
    const { db, repo } = await fresh();
    const a = fx('A', { quartier: 'Akwa', closedPermanently: true });
    await db.transaction(async (tx) => {
      await repo.replaceCity(tx, 'douala', [a]);
      await repo.replaceDuty(tx, [fxCoverage()], [fxDuty(a.lpId)]);
    });
    const set = await repo.loadDataSet();
    expect(set.pharmacies).toEqual([a]);
    expect(set.coverages[0]?.id).toBe('C1');
    expect(set.duties).toEqual([{ coverageId: 'C1', lpId: a.lpId }]);
    expect(await repo.getPharmacy(a.lpId)).toEqual(a);
    expect(await repo.getPharmacy('ZZZ')).toBeNull();
  });
  it('remplacer une ville ne touche pas l’autre ni les favoris', async () => {
    const { db, repo } = await fresh();
    const d = fx('D1'),
      y = fx('Y1', { city: 'yaounde' });
    await db.transaction(async (tx) => {
      await repo.replaceCity(tx, 'douala', [d]);
      await repo.replaceCity(tx, 'yaounde', [y]);
    });
    await repo.addFavorite(d, 5);
    await db.transaction((tx) => repo.replaceCity(tx, 'douala', []));
    expect((await repo.loadDataSet()).pharmacies.map((p) => p.lpId)).toEqual([y.lpId]);
    expect(await repo.listFavorites()).toHaveLength(1);
  });
  it('favoris : ajout, ordre récent d’abord, retrait', async () => {
    const { repo } = await fresh();
    await repo.addFavorite(fx('A'), 1);
    await repo.addFavorite(fx('B'), 2);
    expect((await repo.listFavorites()).map((f) => f.snapshot.name)).toEqual(['Pharmacie Test B', 'Pharmacie Test A']);
    await repo.removeFavorite(fx('B').lpId);
    expect(await repo.listFavorites()).toHaveLength(1);
  });
  it('recherches récentes : 10 max, la plus récente d’abord, effaçables', async () => {
    const { repo } = await fresh();
    for (let i = 0; i < 14; i++) await repo.addRecent(`q${i}`, i);
    const l = await repo.listRecent();
    expect(l).toHaveLength(10);
    expect(l[0]).toBe('q13');
    await repo.addRecent('q5', 100);
    expect((await repo.listRecent())[0]).toBe('q5');
    await repo.addRecent('   ', 200);
    expect(await repo.listRecent()).toHaveLength(10);
    await repo.clearRecent();
    expect(await repo.listRecent()).toEqual([]);
  });
  it('vider le cache garde favoris et recherches', async () => {
    const { db, repo } = await fresh();
    await db.transaction((tx) => repo.replaceCity(tx, 'douala', [fx('A')]));
    await repo.addFavorite(fx('A'), 1);
    await repo.kvSet('lang', 'en');
    await repo.clearCache();
    expect(await repo.countPharmacies()).toBe(0);
    expect(await repo.listFavorites()).toHaveLength(1);
    expect(await repo.kvGet('lang')).toBe('en');
  });
  it('kv : écriture et mise à jour', async () => {
    const { repo } = await fresh();
    await repo.kvSet('k', '1');
    await repo.kvSet('k', '2');
    expect(await repo.kvGet('k')).toBe('2');
    expect(await repo.kvGet('absent')).toBeNull();
  });
});
