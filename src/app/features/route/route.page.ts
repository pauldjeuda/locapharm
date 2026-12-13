import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { Router } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { DataService } from '../../core/data/data.service';
import { formatDistance } from '../../core/geo/geo';
import { LocationService } from '../../core/location/location.service';
import { etaClock, splitDuration } from '../../core/nav/format';
import { NavigationService } from '../../core/nav/navigation.service';
import type { Route, TravelMode } from '../../core/nav/route';
import { ActionsService } from '../../core/system/actions.service';
import { DialogService } from '../../core/system/dialog.service';
import { NowService } from '../../core/system/now.service';
import { PlatformService } from '../../core/system/platform.service';
import { SettingsService } from '../../core/system/settings.service';
import { ThemeService } from '../../core/system/theme.service';
import { LpBanner } from '../../shared/ui/lp-banner';
import { LpIcon } from '../../shared/ui/lp-icon';
import { LpRouteMap, type RouteUser } from '../../shared/ui/lp-route-map';

const MODES: readonly { id: TravelMode; key: string }[] = [
  { id: 'foot', key: 'nav.modeFoot' },
  { id: 'moto', key: 'nav.modeMoto' },
  { id: 'car', key: 'nav.modeCar' },
];

/** Aperçu de l'itinéraire : tracé réel depuis la position de l'utilisateur, modes, durées, alternatives. */
@Component({
  selector: 'lp-route-page',
  imports: [LpRouteMap, LpIcon, LpBanner, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'ion-page' },
  template: `
    <div class="relative h-full w-full overflow-hidden bg-lp-bg text-lp-fg">
      <lp-route-map
        class="absolute inset-0"
        [route]="nav.route()"
        [alternatives]="nav.routes()"
        [dest]="dest()"
        [user]="user()"
        [dark]="theme.dark()"
        [padding]="{ top: 110, bottom: 380 }"
        mode="fit"
        (failed)="mapFailed.set(true)"
      />
      <div class="absolute inset-x-0 top-0 flex items-center gap-2 px-4 pt-[max(env(safe-area-inset-top),16px)]">
        <button
          type="button"
          class="flex h-12 w-12 flex-none items-center justify-center rounded-full bg-lp-card shadow-md"
          [attr.aria-label]="'nav.back' | transloco"
          (click)="back()"
        >
          <lp-icon name="arrow-back" [size]="22" />
        </button>
        <div class="min-w-0 flex-1 truncate rounded-full bg-lp-card px-4 py-3 text-[14px] font-semibold shadow-md">
          {{ 'nav.myPosition' | transloco }} → {{ dest()?.name }}
        </div>
      </div>

      <section
        class="absolute inset-x-0 bottom-0 max-h-[70%] overflow-y-auto rounded-t-3xl bg-lp-card px-5 pb-[max(env(safe-area-inset-bottom),20px)] pt-4 shadow-[0_-8px_24px_rgba(0,0,0,.18)]"
        [attr.aria-label]="'nav.previewTitle' | transloco"
      >
        <div class="mb-3 flex gap-2" role="tablist">
          @for (m of modes; track m.id) {
            <button
              type="button"
              role="tab"
              class="flex-1 rounded-2xl px-3 py-2 text-center text-[13px] font-semibold"
              [class]="nav.mode() === m.id ? 'bg-lp-ink text-lp-onink' : 'bg-lp-chip text-lp-fg'"
              [attr.aria-selected]="nav.mode() === m.id"
              [disabled]="!nav.plan()[m.id]"
              (click)="nav.setMode(m.id)"
            >
              <span class="block">{{ m.key | transloco }}</span>
              <span class="block text-[12px] opacity-80">{{ chip(m.id) }}</span>
            </button>
          }
        </div>

        @if (nav.phase() === 'planning') {
          <p class="py-6 text-center text-[15px]" role="status">
            {{ (hasPosition() ? 'nav.calculating' : 'nav.locating') | transloco }}
          </p>
        } @else if (route(); as r) {
          <div class="flex items-end justify-between gap-3">
            <div>
              <div class="text-[32px] font-bold leading-9">{{ duration(r) }}</div>
              <div class="text-[14px] text-lp-muted">
                {{ distance(r.distanceM) }} ·
                {{ 'nav.arrivalAt' | transloco: { time: eta(r) } }}
              </div>
              @if (r.estimated) {
                <div class="text-[12px] text-lp-muted">{{ 'nav.estimated' | transloco }}</div>
              }
            </div>
          </div>
          @if (nav.routes().length > 1) {
            <ul class="mt-3 space-y-2" role="listbox">
              @for (a of nav.routes(); track a.id; let i = $index) {
                <li>
                  <button
                    type="button"
                    role="option"
                    class="flex w-full items-center justify-between rounded-2xl border px-4 py-3 text-left"
                    [class]="nav.alt() === i ? 'border-lp-ink bg-lp-chip' : 'border-lp-line'"
                    [attr.aria-selected]="nav.alt() === i"
                    (click)="nav.alt.set(i)"
                  >
                    <span class="min-w-0 truncate text-[14px] font-semibold">
                      {{ a.via ? ('nav.via' | transloco: { via: a.via }) : ('nav.viaUnknown' | transloco) }}
                    </span>
                    <span class="ml-2 flex-none text-[13px] text-lp-muted">
                      @if (i === 0) {
                        <b class="mr-2 rounded-full bg-lp-accent px-2 py-0.5 text-[11px] text-lp-ink">{{
                          'nav.fastest' | transloco
                        }}</b>
                      }
                      {{ duration(a) }} · {{ distance(a.distanceM) }}
                    </span>
                  </button>
                </li>
              }
            </ul>
          }
        }

        @if (nav.errorKey(); as e) {
          <div class="mt-3">
            <lp-banner [tone]="nav.straight() ? 'warning' : 'error'">{{ e | transloco }}</lp-banner>
          </div>
        }
        @if (mapFailed()) {
          <div class="mt-3">
            <lp-banner tone="warning">{{ 'map.tilesFailed' | transloco }}</lp-banner>
          </div>
        }
        <div class="mt-3">
          <lp-banner>{{ 'nav.callFirst' | transloco }}</lp-banner>
        </div>

        <div class="mt-4 flex gap-3">
          <button
            type="button"
            class="flex h-14 w-14 flex-none items-center justify-center rounded-full border-2 border-lp-ink"
            [attr.aria-label]="'nav.callPharmacy' | transloco"
            (click)="call()"
          >
            <lp-icon name="call" [size]="22" />
          </button>
          @if (needsConsent()) {
            <button
              type="button"
              class="flex min-h-[56px] flex-1 items-center justify-center gap-2 rounded-full bg-lp-ink px-6 text-[14px] font-semibold text-lp-onink disabled:opacity-50"
              (click)="askConsent()"
            >
              {{ 'nav.consentOk' | transloco }}
            </button>
          } @else if (nav.straight() || !hasPosition()) {
            <button
              type="button"
              class="flex min-h-[56px] flex-1 items-center justify-center gap-2 rounded-full bg-lp-ink px-6 text-[14px] font-semibold text-lp-onink disabled:opacity-50"
              (click)="retry()"
            >
              {{ 'nav.retry' | transloco }}
            </button>
          } @else {
            <button
              type="button"
              class="flex min-h-[56px] flex-1 items-center justify-center gap-2 rounded-full bg-lp-ink px-6 text-[14px] font-semibold text-lp-onink disabled:opacity-50"
              [disabled]="!route()"
              (click)="start()"
            >
              <lp-icon name="navigate" [size]="20" /> {{ 'nav.startRoute' | transloco }}
            </button>
          }
        </div>
        <button
          type="button"
          class="mt-3 w-full py-2 text-center text-[14px] font-semibold text-lp-muted underline"
          (click)="external()"
        >
          {{ 'nav.openExternal' | transloco }}
        </button>
      </section>
    </div>
  `,
})
export class RoutePage {
  readonly lpId = input.required<string>();
  protected readonly nav = inject(NavigationService);
  protected readonly theme = inject(ThemeService);
  private readonly data = inject(DataService);
  private readonly loc = inject(LocationService);
  private readonly actions = inject(ActionsService);
  private readonly platform = inject(PlatformService);
  private readonly dialog = inject(DialogService);
  private readonly settings = inject(SettingsService);
  private readonly now = inject(NowService);
  private readonly router = inject(Router);
  private readonly t = inject(TranslocoService);

  protected readonly modes = MODES;
  protected readonly mapFailed = signal(false);
  protected readonly pharmacy = computed(() => this.data.byId(this.lpId()));
  protected readonly dest = computed(() => this.pharmacy() ?? null);
  protected readonly route = this.nav.route;
  protected readonly hasPosition = computed(() => !!this.loc.position());
  protected readonly needsConsent = computed(() => this.hasPosition() && !this.nav.consented() && !this.nav.route());
  protected readonly user = computed<RouteUser | null>(() => {
    const p = this.loc.position();
    return p ? { lat: p.lat, lon: p.lon, accuracyM: p.accuracyM, headingDeg: p.headingDeg ?? null } : null;
  });
  private asked = false;

  constructor() {
    effect(() => {
      const p = this.pharmacy();
      if (p) untracked(() => void this.nav.open(p));
    });
    effect(() => {
      if (this.needsConsent() && this.nav.phase() === 'preview' && !this.asked) {
        this.asked = true;
        untracked(() => void this.askConsent());
      }
    });
    inject(DestroyRef).onDestroy(() => this.nav.leave());
  }

  protected chip(m: TravelMode): string {
    const r = this.nav.plan()[m]?.[0];
    if (!r) return '–';
    return (m === 'moto' ? '~' : '') + this.duration(r);
  }

  protected duration(r: Route): string {
    const { h, m } = splitDuration(r.durationS);
    return h > 0 ? this.t.translate('nav.hours', { h, m }) : this.t.translate('nav.minutes', { n: m });
  }

  protected distance(m: number): string {
    return formatDistance(m, this.settings.all().units, this.settings.all().lang);
  }

  protected eta(r: Route): string {
    return etaClock(this.now.now(), r.durationS);
  }

  protected async askConsent(): Promise<void> {
    const ok = await this.dialog.confirm({
      title: this.t.translate('nav.consentTitle'),
      text: this.t.translate('nav.consentText'),
      confirmLabel: this.t.translate('nav.consentOk'),
      cancelLabel: this.t.translate('common.cancel'),
    });
    if (!ok) return;
    this.nav.consent();
    await this.nav.calculate();
  }

  protected retry(): void {
    const p = this.pharmacy();
    if (p)
      void this.nav.open(p).then(() => (this.nav.straight() || !this.nav.route() ? this.nav.calculate() : undefined));
  }

  protected start(): void {
    this.nav.start();
    void this.router.navigate(['/navigate', this.lpId()], { replaceUrl: true });
  }

  protected call(): void {
    const p = this.pharmacy();
    if (p) this.actions.call(p);
  }

  protected external(): void {
    const p = this.pharmacy();
    if (p) void this.platform.openDirections(p);
  }

  protected back(): void {
    void this.router.navigate(['/pharmacy', this.lpId()], { replaceUrl: true });
  }
}
