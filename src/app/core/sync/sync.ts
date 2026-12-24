import { AppError } from '../errors/app-error';
import type { Clock } from '../time/clock';
import { parseCityFile, parseDutyFile, parseEmergency, parseHolidays, parseManifest, semverLt } from '../data/parsers';
import type { Repo } from '../data/repo';
import type { Manifest } from '../models/types';

export interface HttpResponse {
  status: number;
  body: string;
  etag?: string;
}

/** Port HTTP : implémenté avec fetch (web/natif) ; simulé dans les tests. */
export interface HttpPort {
  getText(url: string, opts: { etag?: string; timeoutMs: number }): Promise<HttpResponse>;
  getBytes(url: string, opts: { timeoutMs: number }): Promise<Uint8Array>;
}

export interface SyncResult {
  changed: boolean;
  /** Le serveur a répondu mais ne publie encore aucun jeu de données. */
  unpublished?: boolean;
  updateRequired: boolean;
  manifest?: Manifest;
}

export interface SyncDeps {
  http: HttpPort;
  repo: Repo;
  baseUrl: string;
  clock: Clock;
  sha256: (bytes: Uint8Array) => Promise<string>;
  appVersion: string;
  sleep?: (ms: number) => Promise<void>;
  random?: () => number;
}

type Parsed =
  | { t: 'city'; data: ReturnType<typeof parseCityFile> }
  | { t: 'duty'; data: ReturnType<typeof parseDutyFile> }
  | { t: 'holidays'; data: ReturnType<typeof parseHolidays> }
  | { t: 'emergency'; data: ReturnType<typeof parseEmergency> };

export const TIMEOUT_MS = 10_000;
export const RETRIES = 2;
export const CHECK_INTERVAL_MS = 60 * 60_000;

const kindOf = (path: string): 'douala' | 'yaounde' | 'duty' | 'holidays' | 'emergency' | null => {
  const m = /^(douala|yaounde|duty|holidays|emergency)\./.exec(path);
  return m ? (m[1] as 'douala' | 'yaounde' | 'duty' | 'holidays' | 'emergency') : null;
};

export class SyncService {
  constructor(private readonly d: SyncDeps) {}

  /** Faut-il vérifier ? Au démarrage et au retour au premier plan, si la dernière vérification date de plus de 60 min. */
  async isDue(): Promise<boolean> {
    const last = Number((await this.d.repo.kvGet('lastCheck')) ?? 0);
    return this.d.clock.now() - last > CHECK_INTERVAL_MS;
  }

  /** Synchronisation depuis le serveur : ETag, intégrité sha256, transaction tout ou rien. */
  async sync(): Promise<SyncResult> {
    const sleep = this.d.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
    const rnd = this.d.random ?? Math.random;
    let last: unknown;
    for (let attempt = 0; attempt <= RETRIES; attempt++) {
      try {
        return await this.once();
      } catch (e) {
        last = e;
        const err = AppError.from(e);
        if (!err.retryable || attempt === RETRIES) break;
        await sleep(500 * 2 ** attempt + Math.floor(rnd() * 250));
      }
    }
    throw AppError.from(last);
  }

  private async once(): Promise<SyncResult> {
    const { repo, http, baseUrl } = this.d;
    const etag = (await repo.kvGet('etag')) || undefined;
    const res = await http.getText(`${baseUrl}manifest.json`, { ...(etag ? { etag } : {}), timeoutMs: TIMEOUT_MS });
    if (res.status === 304) {
      await repo.kvSet('lastCheck', String(this.d.clock.now()));
      return { changed: false, updateRequired: await this.updateRequired() };
    }
    if (res.status === 404) {
      // Le serveur répond : l'appareil est en ligne, mais aucun jeu de données n'est publié à cette adresse.
      // Les données embarquées restent la référence ; ce n'est ni une panne réseau ni une erreur à montrer.
      await repo.kvSet('lastCheck', String(this.d.clock.now()));
      return { changed: false, unpublished: true, updateRequired: await this.updateRequired() };
    }
    // Toute autre réponse HTTP prouve que le réseau fonctionne : seul un échec de connexion est « hors ligne ».
    if (res.status !== 200) throw new AppError('SERVER', `HTTP ${res.status}`);
    const manifest = parseManifest(res.body);
    const local = await this.installed();
    // Application plus récente que le serveur : ses fiches embarquées restent, seules les consignes (arrêt, message) comptent.
    const older = !!local && manifest.version < local.version;
    const changed = older
      ? await this.adopt({ ...local, app: manifest.app })
      : await this.apply(manifest, res.body, (p) => http.getBytes(`${baseUrl}${p}`, { timeoutMs: TIMEOUT_MS }));
    if (res.etag) await repo.kvSet('etag', res.etag); // seulement après succès
    await repo.kvSet('lastCheck', String(this.d.clock.now()));
    return { changed, updateRequired: semverLt(this.d.appVersion, manifest.app.minSupported), manifest };
  }

  private async installed(): Promise<Manifest | null> {
    const text = await this.d.repo.kvGet('manifest');
    return text ? parseManifest(text) : null;
  }

  private async adopt(m: Manifest): Promise<boolean> {
    await this.d.repo.kvSet('manifest', JSON.stringify(m));
    return false;
  }

  /**
   * Jeu livré avec l'application : installé s'il est plus récent que celui du téléphone. Sans cela, une mise à jour de
   * l'application gardait les anciennes fiches. L'ETag est oublié pour que la prochaine vérification relise le serveur.
   */
  async installEmbedded(
    manifestText: string,
    fetchFile: (path: string) => Promise<Uint8Array>,
    force = false,
  ): Promise<boolean> {
    const m = parseManifest(manifestText);
    const local = await this.installed();
    if (!force && local && local.version >= m.version) return false;
    await this.apply(m, manifestText, fetchFile);
    await this.d.repo.kvSet('etag', '');
    await this.d.repo.kvSet('lastCheck', '0');
    return true;
  }

  /** Installe un manifeste (réseau ou jeu embarqué). Retourne vrai si des données ont changé. */
  async apply(
    manifest: Manifest,
    manifestText: string,
    fetchFile: (path: string) => Promise<Uint8Array>,
  ): Promise<boolean> {
    const { repo } = this.d;
    const installed = new Set<string>(JSON.parse((await repo.kvGet('files')) ?? '[]') as string[]);
    const todo = manifest.files.filter((f) => !installed.has(f.sha256) && kindOf(f.path));
    const loaded = await Promise.all(
      todo.map(async (f) => {
        const bytes = await fetchFile(f.path);
        if ((await this.d.sha256(bytes)) !== f.sha256) throw new AppError('INTEGRITY', f.path);
        return { f, kind: kindOf(f.path), bytes };
      }),
    );
    // Parser avant d'ouvrir la transaction : une donnée invalide ne touche à rien.
    const parsed: Parsed[] = loaded.map(({ kind, bytes }): Parsed => {
      if (kind === 'douala' || kind === 'yaounde') return { t: 'city', data: parseCityFile(bytes) };
      if (kind === 'duty') return { t: 'duty', data: parseDutyFile(bytes) };
      if (kind === 'holidays') return { t: 'holidays', data: parseHolidays(bytes) };
      return { t: 'emergency', data: parseEmergency(bytes) };
    });
    const allShas = manifest.files.map((f) => f.sha256);
    try {
      await repo.db_().transaction(async (tx) => {
        for (const p of parsed) {
          if (p.t === 'city') await repo.replaceCity(tx, p.data.city, p.data.pharmacies);
          else if (p.t === 'duty') await repo.replaceDuty(tx, p.data.coverages, p.data.duties);
          else if (p.t === 'holidays') await repo.kvSet('holidays', JSON.stringify(p.data), tx);
          else await repo.kvSet('emergency', JSON.stringify(p.data), tx);
        }
        await repo.kvSet('files', JSON.stringify(allShas), tx);
        await repo.kvSet('manifest', manifestText, tx);
      });
    } catch (e) {
      throw e instanceof AppError ? e : new AppError('STORAGE', e instanceof Error ? e.message : undefined);
    }
    return parsed.length > 0;
  }

  async updateRequired(): Promise<boolean> {
    const m = await this.installed();
    return !!m && semverLt(this.d.appVersion, m.app.minSupported);
  }
}
