/**
 * Mise à jour de l'application hors boutique (APK publié dans les releases GitHub).
 * Logique pure : choix de la version, gestion des étiquettes (tags) de versions et des canaux.
 *
 * Convention de nommage d'une pièce jointe : `locapharm-<versionName>-b<build>.apk`
 *  - `build` est le numéro de construction (versionCode Android), strictement croissant : c'est lui qui décide.
 *  - `versionName` (ex. 1.2.0) n'est qu'affiché.
 *
 * Canaux, déduits de l'étiquette (tag) : `apk-latest` est le canal « test » (dernier build de la branche) ;
 * une étiquette `vX.Y.Z` est le canal « stable ». Le drapeau « prerelease » de GitHub n'est pas utilisé,
 * afin que la release de test apparaisse comme « Latest » dans le dépôt.
 */

export type UpdateChannel = 'stable' | 'test';

export interface GhAsset {
  name: string;
  size: number;
  browser_download_url: string;
  digest?: string | null;
}

export interface GhRelease {
  tag_name: string;
  name?: string | null;
  body?: string | null;
  draft: boolean;
  prerelease: boolean;
  html_url: string;
  assets: GhAsset[];
}

export interface UpdateCandidate {
  tag: string;
  channel: UpdateChannel;
  versionName: string;
  build: number;
  url: string;
  fileName: string;
  size: number;
  sha256: string | null;
  notes: string;
  pageUrl: string;
}

export interface InstalledVersion {
  versionName: string;
  build: number;
}

const ASSET_RE = /^locapharm-(\d+\.\d+\.\d+)-b(\d+)\.apk$/;
const SHA_RE = /^sha256:([0-9a-f]{64})$/i;
/** Seuls les APK publiés sur ce dépôt sont acceptés. */
const ALLOWED_URL_PREFIX = 'https://github.com/pauldjeuda/locapharm/releases/download/';

export function parseAsset(name: string): { versionName: string; build: number } | null {
  const m = ASSET_RE.exec(name);
  if (!m) return null;
  const build = Number(m[2]);
  return Number.isSafeInteger(build) && build > 0 ? { versionName: m[1] as string, build } : null;
}

/** Candidats valides d'une liste de releases : brouillons, pièces mal nommées ou URL hors dépôt écartés. */
export function candidates(releases: readonly GhRelease[]): UpdateCandidate[] {
  const out: UpdateCandidate[] = [];
  for (const r of releases) {
    if (r.draft) continue;
    for (const a of r.assets) {
      const p = parseAsset(a.name);
      if (!p || !a.browser_download_url.startsWith(ALLOWED_URL_PREFIX)) continue;
      const sha = a.digest ? SHA_RE.exec(a.digest) : null;
      out.push({
        tag: r.tag_name,
        channel: /^v\d+\.\d+\.\d+$/.test(r.tag_name) ? 'stable' : 'test',
        versionName: p.versionName,
        build: p.build,
        url: a.browser_download_url,
        fileName: a.name,
        size: a.size,
        sha256: sha ? (sha[1] as string).toLowerCase() : null,
        notes: (r.body ?? '').slice(0, 2000),
        pageUrl: r.html_url,
      });
    }
  }
  return out;
}

/**
 * Version à proposer : la plus haute dont le numéro de construction dépasse celui installé.
 * `channels` limite les canaux suivis (le canal stable seul pour une version de boutique).
 */
export function pickUpdate(
  installed: InstalledVersion,
  releases: readonly GhRelease[],
  channels: readonly UpdateChannel[] = ['stable', 'test'],
): UpdateCandidate | null {
  let best: UpdateCandidate | null = null;
  for (const c of candidates(releases)) {
    if (!channels.includes(c.channel) || c.build <= installed.build) continue;
    if (!best || c.build > best.build) best = c;
  }
  return best;
}

export function formatMb(bytes: number): string {
  return `${(bytes / 1_048_576).toFixed(1)}`;
}
