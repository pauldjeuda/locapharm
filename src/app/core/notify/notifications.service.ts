import { Injectable, inject } from '@angular/core';
import { LocalNotifications, type LocalNotificationsPlugin } from '@capacitor/local-notifications';
import { TranslocoService } from '@jsverse/transloco';
import { DialogService } from '../system/dialog.service';
import { LogService } from '../system/log.service';
import { PlatformService } from '../system/platform.service';
import { SettingsService } from '../system/settings.service';

const ARRIVAL_ID = 1;
const ARRIVAL_CHANNEL = 'arrivee';

/** Notification d'arrivée à la pharmacie : créée par le téléphone lui-même, sans internet (D-026). */
@Injectable({ providedIn: 'root' })
export class NotificationsService {
  private readonly platform = inject(PlatformService);
  private readonly settings = inject(SettingsService);
  private readonly dialog = inject(DialogService);
  private readonly log = inject(LogService);
  private readonly t = inject(TranslocoService);

  readonly arrivalSupported = this.platform.isNative;
  /** Plugin natif, remplaçable dans les tests */
  api: Pick<LocalNotificationsPlugin, 'createChannel' | 'schedule' | 'requestPermissions'> = LocalNotifications;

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
    const yes = await this.dialog.confirm({
      title: this.t.translate('notify.arrivalTitle'),
      text: this.t.translate('notify.arrivalText'),
      confirmLabel: this.t.translate('notify.yes'),
      cancelLabel: this.t.translate('notify.no'),
    });
    return this.setArrival(yes);
  }

  /** Renvoie l'état réel : faux si le téléphone refuse les notifications. */
  async setArrival(on: boolean): Promise<boolean> {
    const ok = on && (await this.allow());
    this.settings.set('notifyArrival', ok);
    return ok;
  }

  /** Écran verrouillé ou autre application ouverte : sinon, l'écran d'arrivée suffit. */
  async arrived(pharmacy: string): Promise<void> {
    if (!this.settings.all().notifyArrival || document.visibilityState === 'visible') return;
    try {
      if (this.platform.platform === 'android')
        await this.api.createChannel({
          id: ARRIVAL_CHANNEL,
          name: this.t.translate('notify.arrivalChannel'),
          importance: 4,
          vibration: true,
        });
      await this.api.schedule({
        notifications: [
          {
            id: ARRIVAL_ID,
            channelId: ARRIVAL_CHANNEL,
            // Android : le vrai logo, en couleurs. iPhone : l'icône de l'application, d'office.
            largeIcon: 'ic_notification_logo',
            title: this.t.translate('nav.arrivedTitle'),
            body: this.t.translate('notify.arrivalBody', { name: pharmacy }),
          },
        ],
      });
    } catch (e) {
      this.log.warn(`notification d'arrivée : ${e instanceof Error ? e.message : 'échec'}`);
    }
  }

  /** Demande l'autorisation du téléphone, si elle n'est pas déjà donnée. */
  async allow(): Promise<boolean> {
    try {
      return (await this.api.requestPermissions()).display === 'granted';
    } catch {
      return false;
    }
  }
}
