import { Injectable, computed, inject, signal } from '@angular/core';
import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { AppError } from '../errors/app-error';
import { FeaturesService } from '../system/features.service';
import { LogService } from '../system/log.service';
import { PlatformService } from '../system/platform.service';
import { ApkInstaller } from './apk-installer';
import { formatMb, pickUpdate, type GhRelease, type InstalledVersion, type UpdateCandidate } from './update';

export type UpdateState =
  'idle' | 'checking' | 'uptodate' | 'available' | 'permission' | 'downloading' | 'ready' | 'error' | 'unsupported';

const RELEASES_URL = 'https://api.github.com/repos/pauldjeuda/locapharm/releases?per_page=30';

/** Vérifie, télécharge (avec progression) puis lance l'installation d'une version plus récente. */
@Injectable({ providedIn: 'root' })
export class UpdateService {
  private readonly platform = inject(PlatformService);
  private readonly log = inject(LogService);
  private readonly features = inject(FeaturesService);

  readonly state = signal<UpdateState>('idle');
  readonly installed = signal<InstalledVersion | null>(null);
  readonly candidate = signal<UpdateCandidate | null>(null);
  readonly received = signal(0);
  readonly total = signal(0);
  readonly errorKey = signal('update.errorGeneric');
  readonly open = signal(false);
  readonly percent = computed(() =>
    this.total() > 0 ? Math.min(100, Math.floor((this.received() / this.total()) * 100)) : -1,
  );
  readonly sizeMb = computed(() => formatMb(this.candidate()?.size ?? 0));
  /** La version du Play Store n'embarque pas ce plugin : Google interdit à une application de s'y mettre à jour elle-même. */
  private readonly installer = this.platform.platform === 'android' && Capacitor.isPluginAvailable('ApkInstaller');
  get supported(): boolean {
    return this.installer && this.features.on('update');
  }

  /** Lit la version installée (nom + numéro de construction) auprès du système. */
  async loadInstalled(): Promise<InstalledVersion | null> {
    if (!this.supported) return null;
    try {
      const i = await App.getInfo();
      const v = { versionName: i.version, build: Number(i.build) };
      this.installed.set(v);
      return v;
    } catch {
      return null;
    }
  }

  async check(): Promise<void> {
    this.open.set(true);
    if (!this.supported) {
      this.state.set('unsupported');
      return;
    }
    if (this.state() === 'downloading') return;
    this.state.set('checking');
    this.candidate.set(null);
    try {
      const installed = this.installed() ?? (await this.loadInstalled());
      if (!installed || !Number.isFinite(installed.build)) throw new AppError('UNKNOWN');
      const releases = await this.fetchReleases();
      const c = pickUpdate(installed, releases);
      this.candidate.set(c);
      this.state.set(c ? 'available' : 'uptodate');
    } catch (e) {
      this.fail(e);
    }
  }

  async download(): Promise<void> {
    const c = this.candidate();
    if (!c || this.state() === 'downloading') return;
    try {
      if (!(await ApkInstaller.canInstall()).allowed) {
        this.state.set('permission');
        return;
      }
      this.received.set(0);
      this.total.set(c.size);
      this.state.set('downloading');
      const h = await ApkInstaller.addListener('progress', (p) => {
        this.received.set(p.received);
        if (p.total > 0) this.total.set(p.total);
      });
      try {
        await ApkInstaller.download({ url: c.url, fileName: c.fileName, ...(c.sha256 ? { sha256: c.sha256 } : {}) });
      } finally {
        await h.remove();
      }
      this.state.set('ready');
      await this.install();
    } catch (e) {
      this.fail(e);
    }
  }

  async install(): Promise<void> {
    const c = this.candidate();
    if (!c) return;
    try {
      await ApkInstaller.install({ fileName: c.fileName });
    } catch (e) {
      this.fail(e);
    }
  }

  async cancelDownload(): Promise<void> {
    await ApkInstaller.cancel().catch(() => undefined);
    this.state.set('available');
  }

  async openPermissionSettings(): Promise<void> {
    await ApkInstaller.openInstallSettings().catch(() => undefined);
  }

  close(): void {
    if (this.state() === 'downloading') return;
    this.open.set(false);
  }

  private async fetchReleases(): Promise<GhRelease[]> {
    let res: Response;
    try {
      res = await fetch(RELEASES_URL, {
        headers: { Accept: 'application/vnd.github+json' },
        credentials: 'omit',
        cache: 'no-cache',
        signal: AbortSignal.timeout(15_000),
      });
    } catch {
      throw new AppError('NETWORK');
    }
    // Une réponse HTTP prouve que la connexion fonctionne : jamais « pas de connexion ».
    if (!res.ok) throw new AppError('SERVER', `HTTP ${res.status}`);
    const json: unknown = await res.json();
    if (!Array.isArray(json)) throw new AppError('INVALID_DATA');
    return json as GhRelease[];
  }

  private fail(e: unknown): void {
    const msg = e instanceof Error ? e.message : String(e);
    const code = (e as { code?: string }).code ?? msg;
    this.log.error(`mise à jour : ${msg}`);
    this.errorKey.set(
      code === 'INTEGRITY'
        ? 'update.errorIntegrity'
        : code === 'STORAGE'
          ? 'update.errorStorage'
          : code === 'CANCELLED'
            ? 'update.errorGeneric'
            : e instanceof AppError && e.code === 'SERVER'
              ? 'update.errorServer'
              : (e instanceof AppError && e.code === 'NETWORK') || code === 'NETWORK' || code.startsWith('HTTP_')
                ? 'update.errorNetwork'
                : 'update.errorGeneric',
    );
    this.state.set(code === 'CANCELLED' ? 'available' : 'error');
  }
}
