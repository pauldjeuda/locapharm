import {
  cityOf,
  cleanText,
  normalizeName,
  normalizePhones,
  normalizeWebsite,
  normalizeWheelchair,
} from './normalize.mjs';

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
    openingHours: cleanText(t.opening_hours),
    quartier: cleanText(t['addr:suburb'] ?? t['addr:neighbourhood'] ?? t['addr:quarter']),
    street: cleanText(t['addr:street']),
    wheelchair: normalizeWheelchair(t.wheelchair),
    website: normalizeWebsite(t.website ?? t['contact:website']),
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
    // `locality` d'Overture désigne en général la ville, pas le quartier : jamais utilisé comme quartier.
    quartier: undefined,
    street: cleanText(p.addresses?.[0]?.freeform),
    website: normalizeWebsite(p.websites?.[0]),
    closed: p.operating_status === 'permanently_closed',
    city: cityOf(lat, lon),
    retrievedAt,
  };
}
