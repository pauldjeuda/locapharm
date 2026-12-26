import { Injectable, effect, inject, signal, untracked } from '@angular/core';
import { Router } from '@angular/router';
import { TranslocoService } from '@jsverse/transloco';
import { DialogService } from '../system/dialog.service';
import { LogService } from '../system/log.service';
import { PlatformService } from '../system/platform.service';
import { SettingsService } from '../system/settings.service';
import { UpdateService } from '../update/update.service';
import { NotificationsService } from './notifications.service';
import { PushTopics, type PushKind, type PushTopicsPlugin } from './push-topics';

const LAUNCHES = 'lp.launches';
/** Thèmes déjà demandés : se désabonner d'un thème jamais suivi inscrirait le téléphone chez Google pour rien. */
const FOLLOWED = 'lp.topics';

/**
 * Notifications envoyées par l'éditeur depuis la console Firebase, par thème : nouvelle version (APK de GitHub) et
 * information importante. Coupées par défaut ; l'application n'est inscrite chez Google qu'après un accord.
 */
@Injectable({ providedIn: 'root' })
export class PushService {
  private readonly settings = inject(SettingsService);
  private readonly notify = inject(NotificationsService);
  private readonly update = inject(UpdateService);
  private readonly dialog = inject(DialogService);
  private readonly router = inject(Router);
  private readonly t = inject(TranslocoService);
  private readonly log = inject(LogService);
  private readonly android = inject(PlatformService).platform === 'android';

  /** Plugin natif, remplaçable dans les tests */
  api: PushTopicsPlugin = PushTopics;
  readonly supported = signal(false);

  constructor() {
    // Langue changée : les informations suivantes arrivent dans la nouvelle langue.
    let lang = this.settings.all().lang;
    effect(() => {
      const now = this.settings.all().lang;
      if (now === lang) return;
      lang = now;
      untracked(() => void this.apply());
    });
  }

  /** Au démarrage : ouvre le bon écran si l'on vient d'une notification, et tient les abonnements à jour. */
  async start(): Promise<void> {
    if (!this.android) return;
    try {
      if (!(await this.api.available()).available) return;
      this.supported.set(true);
      await this.api.addListener('opened', ({ kind }) => void this.opened(kind));
      if (this.topics().length > 0) await this.apply();
    } catch (e) {
      this.log.warn(`notifications : ${e instanceof Error ? e.message : 'indisponibles'}`);
    }
  }

  /** Compte les ouvertures : la proposition attend la deuxième, quand l'application a déjà servi. */
  async offer(): Promise<void> {
    if (!this.supported() || this.settings.all().notifyInfo !== null) return;
    const n = Number(localStorage.getItem(LAUNCHES) ?? 0) + 1;
    localStorage.setItem(LAUNCHES, String(n));
    if (n < 2 || this.dialog.request()) return;
    const yes = await this.dialog.confirm({
      title: this.t.translate('notify.infoTitle'),
      text: this.t.translate('notify.infoText'),
      confirmLabel: this.t.translate('notify.yes'),
      cancelLabel: this.t.translate('notify.no'),
    });
    if (!(await this.set('info', yes)) && !yes) return;
    if (yes && this.update.supported) await this.set('version', true);
  }

  /** Renvoie l'état réel : faux si le téléphone refuse les notifications. */
  async set(kind: PushKind, on: boolean): Promise<boolean> {
    const ok = on && (await this.notify.allow());
    this.settings.set(kind === 'info' ? 'notifyInfo' : 'notifyVersion', ok);
    await this.apply();
    return ok;
  }

  async apply(): Promise<void> {
    if (!this.supported()) return;
    const topics = this.topics();
    const before = (localStorage.getItem(FOLLOWED) ?? '').split(',').filter((x) => x);
    if (topics.length === 0 && before.length === 0) return;
    try {
      await this.api.setTopics({
        topics,
        remove: before.filter((x) => !topics.includes(x)),
        infoName: this.t.translate('notify.info'),
        versionName: this.t.translate('notify.version'),
      });
      localStorage.setItem(FOLLOWED, topics.join(','));
    } catch (e) {
      this.log.warn(`abonnement aux notifications : ${e instanceof Error ? e.message : 'échec'}`);
    }
  }

  private topics(): string[] {
    const s = this.settings.all();
    const out: string[] = [];
    if (s.notifyInfo) out.push(`infos-${s.lang}`);
    if (s.notifyVersion && this.update.supported) out.push('version-android');
    return out;
  }

  private async opened(kind: PushKind): Promise<void> {
    if (kind !== 'version' || !this.update.supported) return;
    await this.router.navigateByUrl('/tabs/settings');
    await this.update.check();
  }
}
