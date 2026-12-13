import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Router } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { LocationService } from '../../core/location/location.service';
import { CITY_IDS, type CityId } from '../../core/models/types';
import { CITY_NAMES } from '../../core/geo/geo';
import { ToastService } from '../../core/system/toast.service';
import { PlatformService } from '../../core/system/platform.service';
import { LpBanner } from '../../shared/ui/lp-banner';
import { LpButton } from '../../shared/ui/lp-button';
import { LpIcon } from '../../shared/ui/lp-icon';

/** Écran de contexte avant la demande système. Refus, GPS coupé et position approximative sont des états normaux. */
@Component({
  selector: 'lp-permission-page',
  imports: [LpButton, LpBanner, LpIcon, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'ion-page' },
  template: `
    <div class="lp-scroll flex flex-col px-6 pb-8 pt-[calc(var(--lp-safe-top)+48px)]">
      <div class="flex flex-1 flex-col items-center text-center">
        <div class="mb-8 flex h-32 w-32 items-center justify-center rounded-full bg-lp-chip">
          <lp-icon name="location" [size]="60" />
        </div>
        <h1 class="font-syne text-[28px] font-extrabold leading-9 lp-wrap">{{ 'permission.title' | transloco }}</h1>
        <p class="mt-3 max-w-sm text-[16px] leading-6 text-lp-muted lp-wrap">{{ 'permission.text' | transloco }}</p>
        <div class="mt-6 flex flex-wrap justify-center gap-2 text-[12px] font-semibold">
          <span class="rounded-full bg-lp-chip px-3 py-2">{{ 'permission.badgeLocal' | transloco }}</span>
          <span class="rounded-full bg-lp-chip px-3 py-2">{{ 'permission.badgeNow' | transloco }}</span>
        </div>
        @switch (state()) {
          @case ('denied') {
            <div class="mt-6 w-full text-left">
              <lp-banner tone="warning"
                ><strong class="block">{{ 'permission.denied' | transloco }}</strong
                >{{ 'permission.deniedText' | transloco }}</lp-banner
              >
            </div>
          }
          @case ('gps_off') {
            <div class="mt-6 w-full text-left">
              <lp-banner tone="warning"
                ><strong class="block">{{ 'permission.gpsOff' | transloco }}</strong
                >{{ 'permission.gpsOffText' | transloco }}</lp-banner
              >
            </div>
          }
          @case ('approximate') {
            <div class="mt-6 w-full text-left">
              <lp-banner tone="info"
                ><strong class="block">{{ 'permission.approximate' | transloco }}</strong
                >{{ 'permission.approximateText' | transloco }}</lp-banner
              >
            </div>
          }
        }
      </div>
      <div class="mt-6 flex flex-col gap-3">
        @if (state() === 'gps_off') {
          <lp-button variant="primary" (pressed)="ask()">{{ 'permission.recheck' | transloco }}</lp-button>
        } @else if (state() === 'denied') {
          <lp-button variant="primary" (pressed)="settings()">{{ 'permission.openSettings' | transloco }}</lp-button>
        } @else if (state() === 'precise' || state() === 'approximate') {
          <lp-button variant="primary" [arrow]="true" (pressed)="go()">{{ 'common.next' | transloco }}</lp-button>
        } @else {
          <lp-button variant="primary" (pressed)="ask()">{{ 'permission.authorize' | transloco }}</lp-button>
        }
        @for (c of cities; track c) {
          <lp-button variant="outline" (pressed)="pick(c)">{{
            'search.chooseCity' | transloco: { city: names[c] }
          }}</lp-button>
        }
      </div>
    </div>
  `,
})
export class PermissionPage {
  private readonly loc = inject(LocationService);
  private readonly router = inject(Router);
  private readonly platform = inject(PlatformService);
  private readonly toast = inject(ToastService);
  private readonly t = inject(TranslocoService);
  protected readonly cities = CITY_IDS;
  protected readonly names = CITY_NAMES;
  protected readonly state = computed(() => this.loc.permission());

  protected async ask(): Promise<void> {
    const level = await this.loc.ask();
    if (level === 'precise') this.go();
  }
  protected settings(): void {
    void this.platform.openAppSettings().then((ok) => {
      if (!ok) this.toast.show(this.t.translate('permission.deniedText'));
    });
  }
  protected pick(c: CityId): void {
    this.loc.chooseCity(c);
    this.go();
  }
  protected go(): void {
    void this.router.navigateByUrl('/tabs/map', { replaceUrl: true });
  }
}
