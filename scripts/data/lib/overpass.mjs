/**
 * Serveurs Overpass publics (https://wiki.openstreetmap.org/wiki/Overpass_API). VK Maps accepte tout projet ; le serveur
 * principal demande un usage léger (deux requêtes par jour ici) et répond souvent 502 ; private.coffee sert de dernier recours.
 */
export const ENDPOINTS = [
  'https://maps.vk.com/osm/tools/overpass/api/interpreter',
  'https://overpass-api.de/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
];
const UA = 'locapharm-data/1.0 (+https://github.com/pauldjeuda/locapharm)';
const MAX_AGE_MS = 7 * 86_400_000;

/** Refuse tout ce qui n'est pas une réponse complète et récente : page d'erreur XML, résultat tronqué, vide ou périmé. */
export function parseOverpass(text, nowMs) {
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    const plain = text
      .replace(/<[^>]*>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    throw new Error(`réponse non JSON (${plain.slice(0, 160)})`);
  }
  if (json.remark) throw new Error(`résultat incomplet (${String(json.remark).slice(0, 160)})`);
  if (!Array.isArray(json.elements) || json.elements.length === 0) throw new Error('réponse sans éléments');
  const base = Date.parse(json.osm3s?.timestamp_osm_base ?? '');
  if (Number.isFinite(base) && nowMs - base > MAX_AGE_MS) throw new Error('base du serveur vieille de plus de 7 jours');
  return json;
}

/** Trois tours des serveurs, pause longue entre les tours. Renvoie null si tous sont indisponibles. */
export async function queryOverpass(
  query,
  {
    fetchFn = fetch,
    sleep = (ms) => new Promise((r) => setTimeout(r, ms)),
    log = console.error,
    rounds = 3,
    now = Date.now,
  } = {},
) {
  for (let round = 0; round < rounds; round++) {
    if (round > 0) await sleep(90_000 * round);
    for (const url of ENDPOINTS) {
      const host = new URL(url).host;
      try {
        const res = await fetchFn(url, {
          method: 'POST',
          headers: { 'User-Agent': UA, 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ data: query }),
          signal: AbortSignal.timeout(90_000),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = parseOverpass(await res.text(), now());
        log(`Overpass ${host} : réponse valide`);
        return json;
      } catch (e) {
        log(`Overpass ${host} : ${e.message} (tour ${round + 1})`);
      }
      await sleep(5_000);
    }
  }
  return null;
}
