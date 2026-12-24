import { beforeEach, describe, expect, it } from 'vitest';
import { migrate } from '../data/migrations';
import { Repo } from '../data/repo';
import { AppError } from '../errors/app-error';
import { FixedClock } from '../time/clock';
import { NodeSqlDb } from '../testing/node-sql-db';
import { bytes, fx, fxCoverage, fxDuty, makeServer, sha, type FakeServer } from '../testing/fixtures';
import { RETRIES, SyncService, type HttpPort } from './sync';

const BASE = 'https://data.example.test/';

function httpFor(s: () => FakeServer): HttpPort {
  return {
    async getText(url, opts) {
      const srv = s();
      srv.hits.manifest++;
      if (srv.failManifest) return { status: srv.failManifest, body: '' };
      if (opts.etag === srv.etag) return { status: 304, body: '' };
      return { status: 200, body: srv.manifest, etag: srv.etag };
    },
    async getBytes(url) {
      const srv = s();
      const path = url.replace(BASE, '');
      srv.hits.files.push(path);
      if (srv.failFile && path.startsWith(srv.failFile)) throw new AppError('NETWORK', 'coupure');
      const b = srv.files.get(path);
      if (!b) throw new AppError('NETWORK', '404');
      return b;
    },
  };
}

let db: NodeSqlDb;
let repo: Repo;
let srv: FakeServer;
let clock: FixedClock;
const sleeps: number[] = [];

const svc = (version = '1.0.0'): SyncService =>
  new SyncService({
    http: httpFor(() => srv),
    repo,
    baseUrl: BASE,
    clock,
    sha256: sha,
    appVersion: version,
    sleep: async (ms) => void sleeps.push(ms),
    random: () => 0,
  });

beforeEach(async () => {
  db = new NodeSqlDb();
  await migrate(db);
  repo = new Repo(db);
  clock = new FixedClock(Date.parse('2026-12-14T10:00:00+01:00'));
  sleeps.length = 0;
  srv = await makeServer({ douala: [fx('A'), fx('B')], yaounde: [fx('Y', { city: 'yaounde' })] });
});

describe('synchronisation', () => {
  it('première synchro : installe toutes les données', async () => {
    const r = await svc().sync();
    expect(r.changed).toBe(true);
    expect(await repo.countPharmacies()).toBe(3);
    expect(await repo.kvGet('etag')).toBe(srv.etag);
  });

  it('scénario 4 : synchro réussie → nouvelle garde visible', async () => {
    await svc().sync();
    expect((await repo.loadDataSet()).coverages).toEqual([]);
    srv = await makeServer(
      { douala: [fx('A'), fx('B')], yaounde: [fx('Y', { city: 'yaounde' })] },
      { coverages: [fxCoverage()], duties: [fxDuty(fx('A').lpId)] },
    );
    const r = await svc().sync();
    expect(r.changed).toBe(true);
    const set = await repo.loadDataSet();
    expect(set.coverages).toHaveLength(1);
    expect(set.duties[0]?.lpId).toBe(fx('A').lpId);
  });

  it('ETag identique : 304, aucun fichier téléchargé', async () => {
    await svc().sync();
    srv.hits.files.length = 0;
    const r = await svc().sync();
    expect(r.changed).toBe(false);
    expect(srv.hits.files).toEqual([]);
  });

  it('seuls les fichiers modifiés sont téléchargés', async () => {
    await svc().sync();
    srv.hits.files.length = 0;
    srv = {
      ...(await makeServer({ douala: [fx('A'), fx('B'), fx('C')], yaounde: [fx('Y', { city: 'yaounde' })] })),
      hits: { manifest: 0, files: [] },
    };
    await svc().sync();
    expect(srv.hits.files).toHaveLength(1);
    expect(srv.hits.files[0]).toMatch(/^douala\./);
    expect(await repo.countPharmacies()).toBe(4);
  });

  it('scénario 5 : sha256 faux → ancienne donnée intacte, étag non mis à jour', async () => {
    await svc().sync();
    const before = await repo.loadDataSet();
    const etagBefore = await repo.kvGet('etag');
    srv = await makeServer({ douala: [fx('X')], yaounde: [] });
    const douala = [...srv.files.keys()].find((k) => k.startsWith('douala.')) as string;
    srv.files.set(douala, bytes({ city: 'douala', pharmacies: [fx('FALSIFIE')] }));
    await expect(svc().sync()).rejects.toMatchObject({ code: 'INTEGRITY' });
    expect(await repo.loadDataSet()).toEqual(before);
    expect(await repo.kvGet('etag')).toBe(etagBefore);
  });

  it('scénario 6 : coupure pendant la synchro → base cohérente', async () => {
    await svc().sync();
    const before = await repo.loadDataSet();
    srv = await makeServer({ douala: [fx('N1'), fx('N2'), fx('N3')], yaounde: [fx('NY', { city: 'yaounde' })] });
    srv.failFile = 'yaounde.';
    await expect(svc().sync()).rejects.toMatchObject({ code: 'NETWORK' });
    expect(await repo.loadDataSet()).toEqual(before);
  });

  it('échec en cours de transaction : annulation complète', async () => {
    await svc().sync();
    const before = await repo.loadDataSet();
    srv = await makeServer({ douala: [fx('N1')], yaounde: [fx('NY', { city: 'yaounde' })] });
    const real = repo.replaceCity.bind(repo);
    let n = 0;
    repo.replaceCity = async (tx, city, list) => {
      await real(tx, city, list);
      if (++n === 2) throw new Error('disque plein');
    };
    await expect(svc().sync()).rejects.toMatchObject({ code: 'STORAGE' });
    expect(await repo.loadDataSet()).toEqual(before);
  });

  it('scénario 13 : JSON invalide → refus, ancienne donnée gardée', async () => {
    await svc().sync();
    const before = await repo.loadDataSet();
    srv = await makeServer({ douala: [fx('N1')], yaounde: [] });
    const f = [...srv.files.keys()].find((k) => k.startsWith('douala.')) as string;
    const garbage = new TextEncoder().encode('{pas du json');
    srv.files.set(f, garbage);
    srv.manifest = srv.manifest.replace(/"sha256":"[0-9a-f]{64}"/, `"sha256":"${await sha(garbage)}"`);
    await expect(svc().sync()).rejects.toMatchObject({ code: 'INVALID_DATA' });
    expect(await repo.loadDataSet()).toEqual(before);
  });

  it('refuse une pharmacie au téléphone invalide', async () => {
    srv = await makeServer({ douala: [fx('N1', { phones: ['0123'] })], yaounde: [] });
    await expect(svc().sync()).rejects.toMatchObject({ code: 'INVALID_DATA' });
    expect(await repo.countPharmacies()).toBe(0);
  });

  it('refuse une couverture sans autorisation', async () => {
    srv = await makeServer(
      { douala: [fx('N1')] },
      { coverages: [fxCoverage({ source: { name: 'S', authorization: ' ', retrievedAt: 'x' } })], duties: [] },
    );
    await expect(svc().sync()).rejects.toMatchObject({ code: 'INVALID_DATA' });
  });

  it('erreur 500 : 2 relances avec attente croissante, puis échec typé', async () => {
    srv.failManifest = 500;
    await expect(svc().sync()).rejects.toMatchObject({ code: 'SERVER', retryable: true });
    expect(srv.hits.manifest).toBe(RETRIES + 1);
    expect(sleeps).toEqual([500, 1000]);
  });

  it('nouvelle version de l’application : ses fiches plus récentes remplacent celles du téléphone', async () => {
    srv.manifest = srv.manifest.replace('"v1"', '"202612010000"');
    await svc().sync();
    const app = await makeServer({ douala: [fx('N1')], yaounde: [] });
    const text = app.manifest.replace('"v1"', '"202612240000"');
    const get = async (p: string): Promise<Uint8Array> => app.files.get(p) as Uint8Array;
    expect(await svc().installEmbedded(text, get)).toBe(true);
    expect(await repo.countPharmacies()).toBe(1);
    expect(await svc().isDue()).toBe(true);
    // Deuxième démarrage : rien à refaire.
    expect(await svc().installEmbedded(text, get)).toBe(false);
    // Le serveur, resté sur l'ancien jeu, ne ramène pas les anciennes fiches, mais ses consignes comptent.
    srv.manifest = srv.manifest.replace('"disabled":[]', '"disabled":["navigation"]');
    await svc().sync();
    expect(await repo.countPharmacies()).toBe(1);
    expect(JSON.parse((await repo.kvGet('manifest')) as string)).toMatchObject({
      version: '202612240000',
      app: { disabled: ['navigation'] },
    });
  });

  it('404 sur le manifeste : en ligne, rien de publié, aucune erreur', async () => {
    srv.failManifest = 404;
    await expect(svc().sync()).resolves.toMatchObject({ changed: false, unpublished: true });
    expect(srv.hits.manifest).toBe(1);
  });

  it('403 sur le manifeste : erreur serveur, jamais « hors ligne »', async () => {
    srv.failManifest = 403;
    await expect(svc().sync()).rejects.toMatchObject({ code: 'SERVER' });
  });

  it('une erreur transitoire puis un succès', async () => {
    srv.failManifest = 503;
    const s = svc();
    setTimeout(() => void 0);
    const http = httpFor(() => srv);
    let calls = 0;
    const flaky: HttpPort = {
      getBytes: http.getBytes,
      getText: async (u, o) => (++calls === 1 ? { status: 503, body: '' } : http.getText(u, o)),
    };
    srv.failManifest = undefined;
    const r = await new SyncService({
      http: flaky,
      repo,
      baseUrl: BASE,
      clock,
      sha256: sha,
      appVersion: '1.0.0',
      sleep: async () => void 0,
      random: () => 0,
    }).sync();
    expect(r.changed).toBe(true);
    expect(s).toBeDefined();
  });

  it('manifeste invalide : refus strict', async () => {
    srv.manifest = '{"schema":2}';
    await expect(svc().sync()).rejects.toMatchObject({ code: 'INVALID_DATA' });
  });

  it('chemin de fichier dangereux refusé', async () => {
    srv.manifest = srv.manifest.replace(/douala\.[0-9a-f]{8}\.json/, '../evil.json');
    await expect(svc().sync()).rejects.toMatchObject({ code: 'INVALID_DATA' });
  });

  it('isDue : après 60 min seulement', async () => {
    const s = svc();
    expect(await s.isDue()).toBe(true);
    await s.sync();
    expect(await s.isDue()).toBe(false);
    clock.advance(59 * 60_000);
    expect(await s.isDue()).toBe(false);
    clock.advance(2 * 60_000);
    expect(await s.isDue()).toBe(true);
  });

  it('version minimale : signale la mise à jour sans bloquer les données', async () => {
    srv = await makeServer({ douala: [fx('A')] }, undefined, '2.0.0');
    const r = await svc('1.0.0').sync();
    expect(r.updateRequired).toBe(true);
    expect(await repo.countPharmacies()).toBe(1);
    expect((await svc('2.0.0').sync()).updateRequired).toBe(false);
  });

  it('scénario 10 : un favori survit à une synchro qui retire la fiche', async () => {
    await svc().sync();
    const a = (await repo.getPharmacy(fx('A').lpId)) as ReturnType<typeof fx>;
    await repo.addFavorite(a, 1);
    srv = await makeServer({ douala: [fx('B')], yaounde: [fx('Y', { city: 'yaounde' })] });
    await svc().sync();
    expect(await repo.getPharmacy(a.lpId)).toBeNull();
    const favs = await repo.listFavorites();
    expect(favs).toHaveLength(1);
    expect(favs[0]?.snapshot.name).toBe(a.name);
  });
});
