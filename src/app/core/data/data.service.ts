import { Injectable, computed, inject, signal } from '@angular/core';
import { APP_CONFIG } from '../config/app-config';
import { AppError } from '../errors/app-error';
import { PharmacyIndex } from '../geo/pharmacy-index';
import { CITY_IDS, type Pharmacy } from '../models/types';
import { SearchIndex } from '../search/search';
import { FetchHttp, sha256Hex } from '../system/fetch-http';
import { NowService } from '../system/now.service';
import { PlatformService } from '../system/platform.service';
import { parseManifest } from './parsers';
import { SyncService } from '../sync/sync';
import { DbService } from './db.service';
import type { DataSet, Repo } from './repo';

const EMPTY: DataSet = { pharmacies: [], coverages: [], duties: [], holidays: { years: {} }, emergency: [] };
const EMBEDDED = 'assets/data/';

/** Façade des données : base locale, jeu embarqué, synchronisation silencieuse. */
@Injectable({ providedIn: 'root' })
export class DataService {
  private readonly dbs = inject(DbService);
  private readonly cfg = inject(APP_CONFIG);
  private readonly now = inject(NowService);
  private readonly platform = inject(PlatformService);
  private readonly http = new FetchHttp();
  private repo!: Repo;
  private syncSvc!: SyncService;

  readonly data = signal<DataSet>(EMPTY);
  readonly ready = signal(false);
  readonly syncing = signal(false);
  readonly lastError = signal<AppError | null>(null);
  readonly lastCheck = signal<number | null>(null);
  readonly version = signal<string | null>(null);
  readonly updateRequired = signal(false);
  readonly notice = signal<{ fr: string; en: string } | null>(null);
  readonly disabled = signal<readonly string[]>([]);
  /** État réseau déclaré par le système. « Hors ligne » n'est affiché que si une synchro échoue ET que le système confirme. */
  readonly deviceOffline = signal(false);

  readonly pharmacies = computed(() => this.data().pharmacies);
  /** Villes publiées : seulement celles qui ont au moins une fiche. */
  readonly cities = computed(() => CITY_IDS.filter((c) => this.pharmacies().some((p) => p.city === c)));
  readonly index = computed(() => new PharmacyIndex(this.pharmacies()));
  readonly searchIndex = computed(() => new SearchIndex(this.pharmacies()));
  readonly isHoliday = computed(() => {
    const dates = new Set(Object.values(this.data().holidays.years).flatMap((y) => y.dates));
    return (t: number): boolean => dates.has(new Date(t + 3_600_000).toISOString().slice(0, 10));
  });

  async init(): Promise<void> {
    try {
      this.repo = await this.dbs.repo();
      this.wire();
      if ((await this.repo.countPharmacies()) === 0) await this.installEmbedded();
    } catch {
      this.repo = await this.dbs.rebuild();
      this.wire();
      await this.installEmbedded();
    }
    await this.reload();
    this.ready.set(true);
    void this.platform.online().then((o) => this.deviceOffline.set(!o));
    this.platform.onOnlineChange((o) => this.deviceOffline.set(!o));
  }

  private wire(): void {
    this.syncSvc = new SyncService({
      http: this.http,
      repo: this.repo,
      baseUrl: this.cfg.dataBaseUrl,
      clock: this.now,
      sha256: sha256Hex,
      appVersion: this.cfg.version,
    });
  }

  repository(): Repo {
    return this.repo;
  }

  private async installEmbedded(): Promise<void> {
    const text = (await this.http.getText(`${EMBEDDED}manifest.json`, { timeoutMs: 10_000 })).body;
    await this.syncSvc.apply(parseManifest(text), text, (p) =>
      this.http.getBytes(`${EMBEDDED}${p}`, { timeoutMs: 10_000 }),
    );
  }

  private async reload(): Promise<void> {
    this.data.set(await this.repo.loadDataSet());
    this.lastCheck.set(Number((await this.repo.kvGet('lastCheck')) ?? 0) || null);
    const mText = await this.repo.kvGet('manifest');
    if (mText) {
      const m = parseManifest(mText);
      this.version.set(m.version);
      this.notice.set(m.app.notice ?? null);
      this.disabled.set(m.app.disabled);
    }
    this.updateRequired.set(await this.syncSvc.updateRequired());
  }

  /** Synchronisation silencieuse (démarrage, retour au premier plan) ; `force` = tirer pour rafraîchir. */
  async refresh(force = false): Promise<boolean> {
    if (this.syncing()) return false;
    if (!force && !(await this.syncSvc.isDue())) return false;
    // Pas de présomption « hors ligne » d'après l'état déclaré par le système (parfois faux : VPN, portail captif) :
    // la requête décide, et seul son échec réel est signalé.
    this.syncing.set(true);
    try {
      const r = await this.syncSvc.sync();
      this.lastError.set(null);
      if (r.changed) await this.reload();
      else this.lastCheck.set(this.now.now());
      return r.changed;
    } catch (e) {
      this.lastError.set(AppError.from(e)); // l'ancienne donnée reste affichée
      return false;
    } finally {
      this.syncing.set(false);
    }
  }

  async clearCache(): Promise<void> {
    await this.repo.clearCache();
    await this.installEmbedded();
    await this.reload();
  }

  byId(lpId: string): Pharmacy | undefined {
    return this.pharmacies().find((p) => p.lpId === lpId);
  }
}
