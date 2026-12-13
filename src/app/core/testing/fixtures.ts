// Données FICTIVES réservées aux tests : jamais embarquées dans un build.
import type { Coverage, Duty, Pharmacy } from '../models/types';

export const T0 = '2026-12-13T08:00:00Z';

export const fx = (id: string, over: Partial<Pharmacy> = {}): Pharmacy => ({
  lpId: id.padEnd(26, 'A').slice(0, 26),
  refs: {},
  name: `Pharmacie Test ${id}`,
  aliases: [],
  lat: 4.05,
  lon: 9.7,
  phones: ['+237233421588'],
  city: 'douala',
  openingHours: 'Mo-Su 08:00-20:00',
  sources: [{ name: 'fixture', retrievedAt: T0 }],
  ...over,
});

export const fxCoverage = (over: Partial<Coverage> = {}): Coverage => ({
  id: 'C1',
  city: 'douala',
  start: '2026-12-14T08:00:00+01:00',
  end: '2026-12-21T08:00:00+01:00',
  source: { name: 'Fixture de test', authorization: 'accord-test', retrievedAt: T0 },
  ...over,
});

export const fxDuty = (lpId: string, coverageId = 'C1'): Duty => ({ coverageId, lpId });

const enc = new TextEncoder();
export const bytes = (o: unknown): Uint8Array => enc.encode(JSON.stringify(o));

export async function sha(b: Uint8Array): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', b as BufferSource);
  return [...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, '0')).join('');
}

export interface FakeServer {
  files: Map<string, Uint8Array>;
  manifest: string;
  etag: string;
  failManifest?: number; // statut HTTP à renvoyer
  failFile?: string; // chemin dont le téléchargement échoue
  hits: { manifest: number; files: string[] };
}

export async function makeServer(
  city: Record<string, Pharmacy[]>,
  duty = { coverages: [] as Coverage[], duties: [] as Duty[] },
  minSupported = '1.0.0',
): Promise<FakeServer> {
  const files = new Map<string, Uint8Array>();
  const entries: { path: string; sha256: string; bytes: number }[] = [];
  const add = async (base: string, obj: unknown): Promise<void> => {
    const b = bytes(obj);
    const h = await sha(b);
    const path = `${base}.${h.slice(0, 8)}.json`;
    files.set(path, b);
    entries.push({ path, sha256: h, bytes: b.length });
  };
  for (const c of ['douala', 'yaounde']) await add(c, { city: c, pharmacies: city[c] ?? [] });
  await add('duty', duty);
  await add('holidays', { years: { '2026': { complete: false, dates: ['2026-12-25'] } } });
  await add('emergency', { numbers: [] });
  const manifest = JSON.stringify({
    schema: 1,
    version: 'v1',
    generatedAt: T0,
    files: entries,
    app: { minSupported, latest: '1.0.0', disabled: [] },
  });
  // L'ETag d'un serveur réel suit le contenu du manifeste entier.
  const etag = `"${(await sha(enc.encode(manifest))).slice(0, 12)}"`;
  return { files, manifest, etag, hits: { manifest: 0, files: [] } };
}
