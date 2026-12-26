import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Router } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { DataService } from '../../core/data/data.service';
import { CITY_NAMES } from '../../core/geo/geo';
import { APP_CONFIG } from '../../core/config/app-config';
import { LocationService } from '../../core/location/location.service';
import { CITY_IDS, type CityId, type Units } from '../../core/models/types';
import { EcoService } from '../../core/system/eco.service';
import { DialogService } from '../../core/system/dialog.service';
import { EmergencyService } from '../../core/system/emergency.service';
import { RoutingConsent } from '../../core/nav/routing-consent';
import { NotificationsService } from '../../core/notify/notifications.service';
import { PlatformService } from '../../core/system/platform.service';
import { SettingsService, type EcoMode, type ThemeMode } from '../../core/system/settings.service';
import { ToastService } from '../../core/system/toast.service';
import type { Lang } from '../../core/i18n/format';
import { UpdateService } from '../../core/update/update.service';
import { UpdateSheet } from './update-sheet';
import { PushToggles } from './push-toggles';
import { VoiceCard } from './voice-card';
import { LpDatePipe, LpDateYearPipe } from '../../shared/pipes/format.pipes';
import { LpButton } from '../../shared/ui/lp-button';
import { LpIcon } from '../../shared/ui/lp-icon';
import { LpSegmented } from '../../shared/ui/lp-segmented';
import { LpSlider } from '../../shared/ui/lp-slider';
import { LpToggle } from '../../shared/ui/lp-toggle';
import { LpTopBar } from '../../shared/ui/lp-top-bar';

interface LinkRow {
  key: string;
  icon: string;
  url: string;
}

@Component({
  selector: 'lp-settings-page',
  imports: [
    LpTopBar,
    LpSegmented,
    LpSlider,
    LpToggle,
    LpButton,
    LpIcon,
    LpDatePipe,
    LpDateYearPipe,
    UpdateSheet,
    VoiceCard,
    PushToggles,
    TranslocoPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'ion-page' },
  templateUrl: './settings.page.html',
})
export class SettingsPage {
  protected readonly s = inject(SettingsService);
  protected readonly data = inject(DataService);
  protected readonly cfg = inject(APP_CONFIG);
  protected readonly update = inject(UpdateService);
  protected readonly notify = inject(NotificationsService);
  protected readonly consent = inject(RoutingConsent);
  protected readonly emergency = inject(EmergencyService);
  protected readonly eco = inject(EcoService);
  private readonly loc = inject(LocationService);
  private readonly toast = inject(ToastService);
  private readonly dialog = inject(DialogService);
  private readonly platform = inject(PlatformService);
  private readonly router = inject(Router);
  private readonly t = inject(TranslocoService);
  protected readonly cities = CITY_IDS;
  protected readonly names = CITY_NAMES;
  protected readonly links: LinkRow[] = [
    { key: 'settings.helpStatus', icon: 'help-circle-outline', url: '/help/status' },
    { key: 'settings.privacy', icon: 'lock-closed-outline', url: '/legal/privacy' },
    { key: 'settings.terms', icon: 'document-text-outline', url: '/legal/terms' },
    { key: 'settings.disclaimer', icon: 'shield-outline', url: '/legal/disclaimerDoc' },
    { key: 'settings.licenses', icon: 'information-circle-outline', url: '/legal/licenses' },
    { key: 'settings.diagnostics', icon: 'bug-outline', url: '/diagnostics' },
  ];

  constructor() {
    void this.update.loadInstalled();
  }

  private label(k: string): string {
    this.s.all();
    return this.t.translate(k);
  }
  protected readonly langOptions = computed(() => [
    { value: 'fr' as Lang, label: this.label('settings.french') },
    { value: 'en' as Lang, label: this.label('settings.english') },
  ]);
  protected readonly themeOptions = computed(() => [
    { value: 'light' as ThemeMode, label: this.label('settings.light') },
    { value: 'dark' as ThemeMode, label: this.label('settings.dark') },
    { value: 'auto' as ThemeMode, label: this.label('settings.auto') },
  ]);
  protected readonly unitOptions = computed(() => [
    { value: 'km' as Units, label: this.label('settings.unitKm') },
    { value: 'mi' as Units, label: this.label('settings.unitMi') },
  ]);
  protected readonly ecoOptions = computed(() => [
    { value: 'auto' as EcoMode, label: this.label('settings.ecoAuto') },
    { value: 'on' as EcoMode, label: this.label('settings.ecoOn') },
    { value: 'off' as EcoMode, label: this.label('settings.ecoOff') },
  ]);
  protected readonly cityOptions = computed(() => [
    { value: 'none', label: this.label('settings.auto') },
    ...CITY_IDS.map((c) => ({ value: c as string, label: CITY_NAMES[c] })),
  ]);

  protected go(url: string): void {
    void this.router.navigateByUrl(url);
  }
  /** Ville par défaut : s'applique tout de suite à la carte ; « Auto » revient à la position réelle. */
  protected setCity(v: string): void {
    if (v === 'none') {
      this.loc.manual.set(null);
      this.s.set('defaultCity', null);
      return;
    }
    this.loc.chooseCity(v as CityId);
  }
  protected async setArrival(on: boolean): Promise<void> {
    const ok = await this.notify.setArrival(on);
    if (on && !ok)
      this.toast.show(this.t.translate('notify.blocked'), {
        actionLabel: this.t.translate('permission.openSettings'),
        action: () => void this.platform.openAppSettings(),
        ms: 6000,
      });
  }
  protected async sync(): Promise<void> {
    const ok = await this.data.refresh(true);
    const failed = !ok && !!this.data.lastError();
    this.toast.show(
      this.t.translate(
        failed ? 'settings.syncFailed' : this.data.unpublished() ? 'settings.syncNothing' : 'settings.syncDone',
      ),
    );
  }
  protected async clear(): Promise<void> {
    const ok = await this.dialog.confirm({
      title: this.t.translate('settings.clearCacheConfirm'),
      text: this.t.translate('settings.clearCacheHint'),
      confirmLabel: this.t.translate('common.confirm'),
      cancelLabel: this.t.translate('common.cancel'),
    });
    if (!ok) return;
    await this.data.clearCache();
    this.toast.show(this.t.translate('settings.cacheCleared'));
  }
  protected contact(bug: boolean): void {
    // Les lignes ne s'affichent que si l'adresse est configurée (gabarit) : rien à faire sans elle.
    if (!this.cfg.contactEmail) return;
    const subject = this.t.translate(bug ? 'report.bugSubject' : 'report.subject');
    const body = bug ? this.t.translate('report.bugBody', { version: this.cfg.version }) : '';
    this.platform.mailto(this.cfg.contactEmail, subject, body);
  }
  protected ecoState(): string {
    this.s.all();
    return this.t.translate(this.eco.auto() ? 'settings.ecoStateOn' : 'settings.ecoStateOff');
  }
}
