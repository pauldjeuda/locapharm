/** Normalisation des noms et téléphones (PLAN § 4.3, étape 2). */

const SMALL = new Set(['de', 'du', 'des', 'la', 'le', 'les', 'et', 'd', 'l', 'au', 'aux']);

export function normalizeName(raw) {
  if (!raw) return '';
  let s = String(raw).replace(/\s+/g, ' ').trim();
  s = s.replace(/^(ph\.?|phie\.?|pharm\.?)(?=\s|$)/i, 'Pharmacie');
  s = s.replace(/\bph\.\s*/gi, 'Pharmacie ');
  if (s === s.toUpperCase() || s === s.toLowerCase()) {
    s = s
      .toLowerCase()
      .split(' ')
      .map((w, i) => (i > 0 && SMALL.has(w) ? w : w.replace(/(^|[-'’])(\p{L})/gu, (_, a, b) => a + b.toUpperCase())))
      .join(' ');
  }
  return s.trim();
}

/** Clé de comparaison : sans accents ni ponctuation. */
export function nameKey(raw) {
  return normalizeName(raw)
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const E164 = /^\+237[26]\d{8}$/;
export const isValidPhone = (p) => E164.test(p);

/** Extrait zéro, un ou plusieurs numéros E.164 d'une chaîne libre. Les numéros invalides sont ignorés. */
export function normalizePhones(raw) {
  if (!raw) return [];
  const out = [];
  for (const part of String(raw).split(/[;,/]|\bou\b|\bet\b/i)) {
    let d = part.replace(/[^\d+]/g, '');
    if (d.startsWith('+237')) d = d.slice(4);
    else if (d.startsWith('00237')) d = d.slice(5);
    else if (d.startsWith('237') && d.length === 12) d = d.slice(3);
    d = d.replace(/\D/g, '');
    if (d.length === 9 && /^[26]/.test(d)) {
      const e = `+237${d}`;
      if (!out.includes(e)) out.push(e);
    }
  }
  return out;
}

/** Dice sur bigrammes : 1 = identique. */
export function similarity(a, b) {
  const x = nameKey(a);
  const y = nameKey(b);
  if (!x || !y) return 0;
  if (x === y) return 1;
  const grams = (s) => {
    const m = new Map();
    for (let i = 0; i < s.length - 1; i++) {
      const g = s.slice(i, i + 2);
      m.set(g, (m.get(g) ?? 0) + 1);
    }
    return m;
  };
  const gx = grams(x);
  const gy = grams(y);
  let inter = 0;
  for (const [g, n] of gx) inter += Math.min(n, gy.get(g) ?? 0);
  const total = [...gx.values()].reduce((s, n) => s + n, 0) + [...gy.values()].reduce((s, n) => s + n, 0);
  return total === 0 ? 0 : (2 * inter) / total;
}

const R = 6371000;
export function distanceM(lat1, lon1, lat2, lon2) {
  const r = (d) => (d * Math.PI) / 180;
  const a =
    Math.sin(r(lat2 - lat1) / 2) ** 2 + Math.cos(r(lat1)) * Math.cos(r(lat2)) * Math.sin(r(lon2 - lon1) / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}

export const CITY_BOUNDS = { douala: [9.62, 3.95, 9.85, 4.15], yaounde: [11.42, 3.75, 11.62, 3.97] };
export function cityOf(lat, lon) {
  for (const [id, [w, s, e, n]] of Object.entries(CITY_BOUNDS))
    if (lon >= w && lon <= e && lat >= s && lat <= n) return id;
  return null;
}

/** Chaîne vide ou blanche → absent ; sinon texte nettoyé. */
export function cleanText(raw) {
  if (raw === undefined || raw === null) return undefined;
  const s = String(raw).replace(/\s+/g, ' ').trim();
  return s === '' ? undefined : s;
}

/** Site web : uniquement une URL http(s) lisible ; sinon absent. */
export function normalizeWebsite(raw) {
  const s = cleanText(raw);
  if (!s) return undefined;
  const withScheme = /^https?:\/\//i.test(s) ? s : /^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(s) ? `https://${s}` : '';
  try {
    const u = new URL(withScheme);
    return (u.protocol === 'http:' || u.protocol === 'https:') && u.hostname.includes('.')
      ? u.href.replace(/\/$/, '')
      : undefined;
  } catch {
    return undefined;
  }
}

export function normalizeWheelchair(raw) {
  const s = cleanText(raw)?.toLowerCase();
  return s === 'yes' || s === 'no' || s === 'limited' ? s : undefined;
}
