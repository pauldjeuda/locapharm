import { AppError } from '../errors/app-error';
import type { CityId, Coverage, Duty, Manifest, Pharmacy } from '../models/types';

/** Validation stricte des données distantes : tout est traité comme du texte non fiable. */
type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v);
const bad = (what: string): never => {
  throw new AppError('INVALID_DATA', what);
};
const str = (v: unknown, what: string, max = 500): string => (typeof v === 'string' && v.length <= max ? v : bad(what));
const num = (v: unknown, what: string): number => (typeof v === 'number' && Number.isFinite(v) ? v : bad(what));
const arr = (v: unknown, what: string, max = 100_000): unknown[] =>
  Array.isArray(v) && v.length <= max ? v : bad(what);
const SEMVER = /^\d+\.\d+\.\d+$/;
const PHONE = /^\+237[26]\d{8}$/;
const SHA = /^[0-9a-f]{64}$/;
const FILE = /^[A-Za-z0-9._-]+\.json$/;
const OFFSET_ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+01:00$/;
const isCity = (v: unknown): v is CityId => v === 'douala' || v === 'yaounde';

export function parseManifest(text: string): Manifest {
  let j: unknown;
  try {
    j = JSON.parse(text);
  } catch {
    return bad('manifest JSON');
  }
  if (!isRec(j) || j['schema'] !== 1) return bad('manifest schema');
  const app = isRec(j['app']) ? j['app'] : bad('manifest app');
  const files = arr(j['files'], 'manifest files', 50).map((f) => {
    if (!isRec(f)) return bad('manifest file');
    const path = str(f['path'], 'file path', 100);
    const sha256 = str(f['sha256'], 'file sha', 64);
    if (!FILE.test(path) || !SHA.test(sha256)) return bad('manifest file format');
    return { path, sha256, bytes: num(f['bytes'], 'file bytes') };
  });
  const minSupported = str(app['minSupported'], 'minSupported', 20);
  const latest = str(app['latest'], 'latest', 20);
  if (!SEMVER.test(minSupported) || !SEMVER.test(latest)) bad('manifest versions');
  const notice = isRec(app['notice'])
    ? { fr: str(app['notice']['fr'], 'notice fr', 300), en: str(app['notice']['en'], 'notice en', 300) }
    : undefined;
  return {
    schema: 1,
    version: str(j['version'], 'version', 40),
    generatedAt: str(j['generatedAt'], 'generatedAt', 40),
    files,
    app: {
      minSupported,
      latest,
      disabled: arr(app['disabled'], 'disabled', 50).map((d) => str(d, 'disabled', 40)),
      ...(notice ? { notice } : {}),
    },
  };
}

function parsePharmacy(v: unknown): Pharmacy {
  if (!isRec(v)) return bad('pharmacy');
  const city = isCity(v['city']) ? v['city'] : bad('pharmacy city');
  const phones = arr(v['phones'], 'phones', 10).map((p) => str(p, 'phone', 20));
  if (!phones.every((p) => PHONE.test(p))) bad('phone format');
  const opt = (k: string, max: number): string | undefined => (v[k] === undefined ? undefined : str(v[k], k, max));
  const refs = isRec(v['refs']) ? v['refs'] : {};
  const sources = arr(v['sources'], 'sources', 10).map((s) => {
    if (!isRec(s)) return bad('source');
    return { name: str(s['name'], 'source name', 80), retrievedAt: str(s['retrievedAt'], 'retrievedAt', 40) };
  });
  const bank = v['bank'] === 'left' || v['bank'] === 'right' ? v['bank'] : undefined;
  const p: Pharmacy = {
    lpId: str(v['lpId'], 'lpId', 26),
    refs: {
      ...(typeof refs['osm'] === 'string' ? { osm: refs['osm'] } : {}),
      ...(typeof refs['overture'] === 'string' ? { overture: refs['overture'] } : {}),
    },
    name: str(v['name'], 'name', 120),
    aliases: arr(v['aliases'] ?? [], 'aliases', 10).map((a) => str(a, 'alias', 120)),
    lat: num(v['lat'], 'lat'),
    lon: num(v['lon'], 'lon'),
    phones,
    city,
    sources,
  };
  const quartier = opt('quartier', 80);
  const landmark = opt('landmark', 160);
  const street = opt('street', 120);
  const website = opt('website', 200);
  const wheelchair =
    v['wheelchair'] === 'yes' || v['wheelchair'] === 'no' || v['wheelchair'] === 'limited'
      ? v['wheelchair']
      : undefined;
  const services = Array.isArray(v['services'])
    ? v['services']
        .filter((s): s is string => typeof s === 'string' && s.trim() !== '')
        .map((s) => s.trim().slice(0, 60))
    : [];
  const openingHours = opt('openingHours', 200);
  const verifiedAt = opt('verifiedAt', 40);
  if (quartier) p.quartier = quartier;
  if (landmark) p.landmark = landmark;
  if (street) p.street = street;
  if (website && /^https?:\/\/\S+$/.test(website)) p.website = website;
  if (wheelchair) p.wheelchair = wheelchair;
  if (services.length > 0) p.services = services.slice(0, 20);
  if (openingHours) p.openingHours = openingHours;
  if (verifiedAt) p.verifiedAt = verifiedAt;
  if (bank) p.bank = bank;
  if (v['closedPermanently'] === true) p.closedPermanently = true;
  if (p.lat < -90 || p.lat > 90 || p.lon < -180 || p.lon > 180) bad('coordinates');
  return p;
}

export function parseCityFile(bytes: Uint8Array): { city: CityId; pharmacies: Pharmacy[] } {
  const j = safeJson(bytes);
  if (!isRec(j) || !isCity(j['city'])) return bad('city file');
  return { city: j['city'], pharmacies: arr(j['pharmacies'], 'pharmacies').map(parsePharmacy) };
}

export function parseDutyFile(bytes: Uint8Array): { coverages: Coverage[]; duties: Duty[] } {
  const j = safeJson(bytes);
  if (!isRec(j)) return bad('duty file');
  const coverages = arr(j['coverages'], 'coverages').map((c): Coverage => {
    if (!isRec(c) || !isRec(c['source']) || !isCity(c['city'])) return bad('coverage');
    const start = str(c['start'], 'start', 30);
    const end = str(c['end'], 'end', 30);
    if (!OFFSET_ISO.test(start) || !OFFSET_ISO.test(end) || !(Date.parse(end) > Date.parse(start)))
      bad('coverage dates');
    const authorization = str(c['source']['authorization'], 'authorization', 200);
    if (!authorization.trim()) bad('authorization');
    const url = c['source']['url'];
    return {
      id: str(c['id'], 'coverage id', 80),
      city: c['city'],
      start,
      end,
      source: {
        name: str(c['source']['name'], 'source name', 120),
        ...(typeof url === 'string' ? { url } : {}),
        authorization,
        retrievedAt: str(c['source']['retrievedAt'], 'retrievedAt', 40),
      },
    };
  });
  const duties = arr(j['duties'], 'duties').map((d): Duty => {
    if (!isRec(d)) return bad('duty');
    return { coverageId: str(d['coverageId'], 'coverageId', 80), lpId: str(d['lpId'], 'lpId', 26) };
  });
  return { coverages, duties };
}

export interface HolidaysFile {
  years: Record<string, { complete: boolean; dates: string[] }>;
}
export function parseHolidays(bytes: Uint8Array): HolidaysFile {
  const j = safeJson(bytes);
  if (!isRec(j) || !isRec(j['years'])) return bad('holidays');
  const years: HolidaysFile['years'] = {};
  for (const [y, v] of Object.entries(j['years'])) {
    if (!/^\d{4}$/.test(y) || !isRec(v)) return bad('holidays year');
    years[y] = { complete: v['complete'] === true, dates: arr(v['dates'], 'dates', 40).map((d) => str(d, 'date', 10)) };
  }
  return { years };
}

export interface EmergencyNumber {
  id: string;
  number: string;
  label: { fr: string; en: string };
  source: string;
  verifiedAt: string;
}
export function parseEmergency(bytes: Uint8Array): EmergencyNumber[] {
  const j = safeJson(bytes);
  if (!isRec(j)) return bad('emergency');
  return arr(j['numbers'], 'numbers', 30).map((n) => {
    if (!isRec(n) || !isRec(n['label'])) return bad('emergency number');
    const number = str(n['number'], 'number', 20);
    if (!/^\+?[0-9]{2,15}$/.test(number)) bad('emergency number format');
    return {
      id: str(n['id'], 'id', 40),
      number,
      label: { fr: str(n['label']['fr'], 'label fr', 80), en: str(n['label']['en'], 'label en', 80) },
      source: str(n['source'], 'source', 200),
      verifiedAt: str(n['verifiedAt'], 'verifiedAt', 10),
    };
  });
}

function safeJson(bytes: Uint8Array): unknown {
  try {
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return bad('JSON');
  }
}

export function semverLt(a: string, b: string): boolean {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) {
    if ((pa[i] ?? 0) !== (pb[i] ?? 0)) return (pa[i] ?? 0) < (pb[i] ?? 0);
  }
  return false;
}
