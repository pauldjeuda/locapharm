import { cityOf, normalizeName, normalizePhones } from './normalize.mjs';

/** Élément Overpass (`out center tags`) → enregistrement brut commun. */
export function fromOsm(el, retrievedAt) {
  const t = el.tags ?? {};
  const lat = el.lat ?? el.center?.lat;
  const lon = el.lon ?? el.center?.lon;
  if (typeof lat !== 'number' || typeof lon !== 'number') return null;
  const name = normalizeName(t.name ?? t['name:fr'] ?? '');
  if (!name) return null;
  return {
    source: 'osm',
    ref: `${el.type}/${el.id}`,
    name,
    aliases: [t.alt_name, t.short_name, t.old_name].filter(Boolean).map(normalizeName),
    lat,
    lon,
    phones: normalizePhones([t.phone, t['contact:phone'], t['contact:mobile'], t.mobile].filter(Boolean).join(';')),
    openingHours: t.opening_hours,
    quartier: t['addr:suburb'] ?? t['addr:neighbourhood'] ?? t['addr:quarter'],
    landmark: t['addr:street'] ?? t['addr:housename'],
    closed: t['disused:amenity'] === 'pharmacy' || t['abandoned:amenity'] === 'pharmacy' || t.disused === 'yes',
    city: cityOf(lat, lon),
    retrievedAt,
  };
}

const PHARMACY_RE = /pharmacy|drugstore|drug_store/i;

/** Feature GeoJSON Overture « place » → enregistrement brut ; filtre sur la confiance et la catégorie. */
export function fromOverture(f, retrievedAt, minConfidence = 0.6) {
  const p = f.properties ?? {};
  const cat = JSON.stringify([p.basic_category, p.taxonomy, p.categories]);
  if (!PHARMACY_RE.test(cat)) return null;
  if (typeof p.confidence === 'number' && p.confidence < minConfidence) return null;
  const coords = f.geometry?.coordinates;
  if (!Array.isArray(coords)) return null;
  const [lon, lat] = coords;
  const name = normalizeName(p.names?.primary ?? '');
  if (!name) return null;
  return {
    source: 'overture',
    ref: String(p.id ?? f.id ?? ''),
    name,
    aliases: [],
    lat,
    lon,
    phones: normalizePhones((p.phones ?? []).join(';')),
    openingHours: undefined,
    quartier: p.addresses?.[0]?.locality ?? undefined,
    landmark: p.addresses?.[0]?.freeform ?? undefined,
    closed: p.operating_status === 'permanently_closed',
    city: cityOf(lat, lon),
    retrievedAt,
  };
}
