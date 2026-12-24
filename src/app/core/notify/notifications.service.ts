import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { TranslocoService } from '@jsverse/transloco';
import { filter, firstValueFrom } from 'rxjs';
import { DialogService } from '../system/dialog.service';
import { LogService } from '../system/log.service';
import { PlatformService } from '../system/platform.service';
import { SettingsService, type Lang } from '../system/settings.service';
import { UpdateService } from '../update/update.service';

interface UpdatePushPlugin {
  /** Faux si l'application a été construite sans configuration Firebase. */
  status(): Promise<{ available: boolean }>;
  subscribe(o: { lang: Lang }): Promise<void>;
  unsubscribe(): Promise<void>;
  addListener(event: 'opened', cb: () => void): Promise<PluginListenerHandle>;
}
/** Plugin natif Android (`UpdatePushPlugin.java`) : Firebase Cloud Messaging. Absent sur iOS et sur le web. */
const UpdatePush = registerPlugin<UpdatePushPlugin>('UpdatePush');

const ARRIVAL_ID = 1;
const ARRIVAL_CHANNEL = 'arrivee';

/**
 * Deux notifications, et deux seulement (D-026) :
 * - arrivée à la pharmacie : créée par le téléphone lui-même, sans internet ;
 * - nouvelle version : envoyée par Firebase, Android seulement.
 */
@Injectable({ providedIn: 'root' })
export class NotificationsService {
  private readonly platform = inject(PlatformService);
  private readonly settings = inject(SettingsService);
  private readonly dialog = inject(DialogService);
  private readonly update = inject(UpdateService);
  private readonly router = inject(Router);
  private readonly log = inject(LogService);
  private readonly t = inject(TranslocoService);

  readonly arrivalSupported = this.platform.isNative;
  readonly updatesSupported = signal(false);
  readonly supported = computed(() => this.arrivalSupported || this.updatesSupported());
  /** Plugins natifs, remplaçables dans les tests */
  api = {
    local: LocalNotifications as Pick<typeof LocalNotifications, 'createChannel' | 'schedule' | 'requestPermissions'>,
    push: UpdatePush,
  };
  private subscribed: Lang | null = null;

  constructor() {
    // Le message est écrit dans la langue de l'application : changer de langue change d'abonnement.
    effect(() => {
      const { notifyUpdates, lang } = this.settings.all();
      if (this.updatesSupported() && notifyUpdates) void this.subscribe(lang);
    });
  }

  async init(): Promise<void> {
    if (this.platform.platform !== 'android') return;
    try {
      this.updatesSupported.set((await this.api.push.status()).available);
      await this.api.push.addListener('opened', () => void this.openUpdate());
      // Jamais au premier lancement : la question arrive quand l'application est déjà connue.
      if (this.settings.all().onboardingDone) {
        await this.reach((url) => url.startsWith('/tabs/map'));
        await this.offerUpdates();
      }
    } catch (e) {
      this.log.warn(`notifications : ${e instanceof Error ? e.message : 'indisponibles'}`);
    }
  }

  /** Texte de la notification permanente affichée pendant un guidage écran verrouillé. */
  trackingNotice(pharmacy: string): { title: string; message: string } {
    return {
      title: this.t.translate('notify.trackingTitle'),
      message: this.t.translate('notify.trackingText', { name: pharmacy }),
    };
  }

  /** Propose une seule fois d'être prévenu à l'arrivée ; vrai si l'utilisateur vient d'accepter. */
  async offerArrival(): Promise<boolean> {
    if (!this.arrivalSupported || this.settings.all().notifyArrival !== null) return false;
    const ok = await this.ask('arrival');
    return ok ? this.setArrival(true) : (this.settings.set('notifyArrival', false), false);
  }

  /** Propose une seule fois d'être prévenu des nouvelles versions. */
  async offerUpdates(): Promise<void> {
    if (!this.updatesSupported() || this.settings.all().notifyUpdates !== null) return;
    if (await this.ask('updates')) await this.setUpdates(true);
    else this.settings.set('notifyUpdates', false);
  }

  /** Renvoie l'état réel : faux si le téléphone refuse les notifications. */
  async setArrival(on: boolean): Promise<boolean> {
    const ok = on && (await this.allow());
    this.settings.set('notifyArrival', ok);
    return ok;
  }

  async setUpdates(on: boolean): Promise<boolean> {
    const ok = on && (await this.allow());
    this.settings.set('notifyUpdates', ok);
    if (!ok) {
      this.subscribed = null;
      await this.api.push.unsubscribe().catch(() => undefined);
    }
    return ok;
  }

  /** Écran verrouillé ou autre application ouverte : sinon, l'écran d'arrivée suffit. */
  async arrived(pharmacy: string): Promise<void> {
    if (!this.settings.all().notifyArrival || document.visibilityState === 'visible') return;
    try {
      if (this.platform.platform === 'android')
        await this.api.local.createChannel({
          id: ARRIVAL_CHANNEL,
          name: this.t.translate('notify.arrivalChannel'),
          importance: 4,
          vibration: true,
        });
      await this.api.local.schedule({
        notifications: [
          {
            id: ARRIVAL_ID,
            channelId: ARRIVAL_CHANNEL,
            title: this.t.translate('nav.arrivedTitle'),
            body: this.t.translate('notify.arrivalBody', { name: pharmacy }),
          },
        ],
      });
    } catch (e) {
      this.log.warn(`notification d'arrivée : ${e instanceof Error ? e.message : 'échec'}`);
    }
  }

  private ask(kind: 'arrival' | 'updates'): Promise<boolean> {
    return this.dialog.confirm({
      title: this.t.translate(`notify.${kind}Title`),
      text: this.t.translate(`notify.${kind}Text`),
      confirmLabel: this.t.translate('notify.yes'),
      cancelLabel: this.t.translate('notify.no'),
    });
  }

  private async allow(): Promise<boolean> {
    try {
      return (await this.api.local.requestPermissions()).display === 'granted';
    } catch {
      return false;
    }
  }

  private async subscribe(lang: Lang): Promise<void> {
    if (this.subscribed === lang) return;
    this.subscribed = lang;
    try {
      await this.api.push.subscribe({ lang });
    } catch {
      // Sans réseau ou sans services Google : nouvel essai au prochain lancement.
      this.subscribed = null;
      this.log.warn('abonnement aux mises à jour impossible pour le moment');
    }
  }

  /** Notification touchée : ouvre directement la feuille de mise à jour, une fois l'écran de démarrage passé. */
  private async openUpdate(): Promise<void> {
    await this.reach((url) => url !== '/' && !url.startsWith('/splash'));
    await this.router.navigateByUrl('/tabs/settings');
    await this.update.check();
  }

  private async reach(there: (url: string) => boolean): Promise<void> {
    if (there(this.router.url)) return;
    await firstValueFrom(
      this.router.events.pipe(filter((e) => e instanceof NavigationEnd && there(e.urlAfterRedirects))),
    );
  }
}
