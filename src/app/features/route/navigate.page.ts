import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { DataService } from '../../core/data/data.service';
import { formatDistance } from '../../core/geo/geo';
import { LocationService } from '../../core/location/location.service';
import { etaClock, splitDuration } from '../../core/nav/format';
import { arrowRotation, maneuverInstruction } from '../../core/nav/instructions';
import { NavigationService } from '../../core/nav/navigation.service';
import { VoiceService } from '../../core/nav/voice.service';
import { ActionsService } from '../../core/system/actions.service';
import { NowService } from '../../core/system/now.service';
import { EcoService } from '../../core/system/eco.service';
import { SettingsService } from '../../core/system/settings.service';
import { ThemeService } from '../../core/system/theme.service';
import { LpBanner } from '../../shared/ui/lp-banner';
import { LpIcon } from '../../shared/ui/lp-icon';
import { LpRouteMap, type RouteUser } from '../../shared/ui/lp-route-map';

/** Guidage en direct : la carte suit la position réelle, le moteur accroche la position au tracé et recalcule si besoin. */
@Component({
  selector: 'lp-navigate-page',
  imports: [LpRouteMap, LpIcon, LpBanner, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'ion-page' },
  template: `
    <div class="relative h-full w-full overflow-hidden bg-lp-bg text-lp-fg">
      <lp-route-map
        #map
        class="absolute inset-0"
        [route]="nav.route()"
        [dest]="nav.dest()"
        [user]="user()"
        [dark]="theme.dark()"
        [mode]="overview() ? 'fit' : 'follow'"
        [speedMps]="speed()"
        [eco]="eco()"
        [padding]="{ top: 190, bottom: 260 }"
        (followChange)="following.set($event)"
        (failed)="mapFailed.set(true)"
      />

      <div class="absolute inset-x-0 top-0 space-y-2 px-4 pt-[max(var(--lp-safe-top),12px)]">
        <div
          class="flex justify-center gap-1 rounded-full bg-lp-card p-1 text-[12px] font-semibold shadow-md"
          role="status"
        >
          @for (s of statuses; track s.id) {
            <span
              class="flex-1 rounded-full px-2 py-1 text-center"
              [class]="status() === s.id ? 'bg-lp-ink text-lp-onink' : 'text-lp-muted'"
            >
              {{ s.key | transloco }}
            </span>
          }
        </div>
        @if (step(); as st) {
          <div class="flex items-center gap-4 rounded-3xl bg-lp-ink p-4 text-lp-onink shadow-lg" aria-live="polite">
            <div class="flex h-14 w-14 flex-none items-center justify-center rounded-2xl bg-lp-accent text-lp-ink">
              <lp-icon name="arrow-up" [size]="34" [style.transform]="'rotate(' + rotation() + 'deg)'" />
            </div>
            <div class="min-w-0 flex-1">
              <div class="text-[26px] font-bold leading-7">{{ distNext() }}</div>
              <div class="truncate text-[15px]">{{ instruction() }}</div>
              @if (st.name && !nav.headingOnly()) {
                <div class="truncate text-[13px] opacity-70">{{ st.name }}</div>
              }
            </div>
          </div>
        }
        @if (nav.headingOnly()) {
          <lp-banner tone="warning">{{ 'nav.headingGuide' | transloco }}</lp-banner>
        } @else if (nav.state()?.phase === 'offRoute') {
          <lp-banner tone="warning">{{ 'nav.offRoute' | transloco }}</lp-banner>
        }
      </div>

      <div class="absolute right-4 top-1/2 flex -translate-y-1/2 flex-col gap-3">
        <button
          type="button"
          class="flex h-12 w-12 items-center justify-center rounded-full bg-lp-card shadow-md"
          [attr.aria-label]="'nav.recenter' | transloco"
          (click)="recenter()"
        >
          <lp-icon name="locate" [size]="22" />
        </button>
        <button
          type="button"
          class="flex h-12 w-12 items-center justify-center rounded-full bg-lp-card text-[12px] font-bold shadow-md"
          [attr.aria-pressed]="overview()"
          [attr.aria-label]="'nav.overview' | transloco"
          (click)="overview.set(!overview())"
        >
          <lp-icon [name]="overview() ? 'contract-outline' : 'expand-outline'" [size]="22" />
        </button>
        <button
          type="button"
          class="flex h-12 w-12 items-center justify-center rounded-full bg-lp-card text-[12px] font-bold shadow-md"
          [attr.aria-pressed]="voice.enabled()"
          [attr.aria-label]="(voice.enabled() ? 'nav.soundOn' : 'nav.soundOff') | transloco"
          (click)="voice.enabled.set(!voice.enabled())"
        >
          {{ voice.enabled() ? '🔊' : '🔇' }}
        </button>
      </div>

      <section
        class="absolute inset-x-0 bottom-0 rounded-t-3xl bg-lp-card px-5 pb-[max(var(--lp-safe-bottom),16px)] pt-4 shadow-[0_-8px_24px_rgba(0,0,0,.18)]"
      >
        <div
          class="absolute -top-20 left-4 flex h-16 w-16 flex-col items-center justify-center rounded-full bg-lp-card shadow-md"
          aria-hidden="true"
        >
          <span class="text-[20px] font-bold leading-5">{{ speedKmh() }}</span>
          <span class="text-[9px] font-semibold text-lp-muted">{{ 'nav.speedUnit' | transloco }}</span>
        </div>
        <div
          class="mb-3 h-1.5 overflow-hidden rounded-full bg-lp-chip"
          role="progressbar"
          [attr.aria-valuenow]="progress()"
          aria-valuemin="0"
          aria-valuemax="100"
        >
          <div class="h-full rounded-full bg-lp-accent transition-all" [style.width.%]="progress()"></div>
        </div>
        <div class="flex items-end justify-between gap-2">
          <div>
            <div class="text-[22px] font-bold leading-6">{{ remainingTime() }} · {{ remainingDist() }}</div>
            <div class="text-[13px] text-lp-muted">{{ 'nav.arrivalAt' | transloco: { time: eta() } }}</div>
          </div>
          @if (nav.dest()?.phones?.length) {
            <button
              type="button"
              class="flex h-12 w-12 flex-none items-center justify-center rounded-full border-2 border-lp-ink"
              [attr.aria-label]="'nav.callPharmacy' | transloco"
              (click)="call()"
            >
              <lp-icon name="call" [size]="22" />
            </button>
          }
        </div>
        <div class="mt-1 truncate text-[14px] font-semibold">{{ nav.dest()?.name }}</div>
        @if (nav.near()) {
          <button
            type="button"
            class="mt-3 min-h-12 w-full rounded-full bg-lp-ink py-3 text-[14px] font-semibold text-lp-onink"
            (click)="nav.arrive()"
          >
            {{ 'nav.iArrived' | transloco }}
          </button>
        }
        <button
          type="button"
          class="mt-3 w-full rounded-full bg-lp-danger py-3 text-[14px] font-semibold text-white"
          (click)="finish()"
        >
          {{ 'nav.finish' | transloco }}
        </button>
        <p class="mt-2 text-center text-[11px] text-lp-muted">{{ 'nav.noBackground' | transloco }}</p>
      </section>
    </div>
  `,
})
export class NavigatePage {
  readonly lpId = input.required<string>();
  protected readonly nav = inject(NavigationService);
  protected readonly theme = inject(ThemeService);
  protected readonly voice = inject(VoiceService);
  private readonly loc = inject(LocationService);
  private readonly data = inject(DataService);
  private readonly actions = inject(ActionsService);
  private readonly settings = inject(SettingsService);
  private readonly now = inject(NowService);
  private readonly router = inject(Router);
  private readonly t = inject(TranslocoService);
  private readonly map = viewChild.required<LpRouteMap>('map');

  protected readonly overview = signal(false);
  protected readonly following = signal(true);
  protected readonly mapFailed = signal(false);
  protected readonly statuses = [
    { id: 'navigating', key: 'nav.statusNavigating' },
    { id: 'rerouting', key: 'nav.statusRerouting' },
    { id: 'weak', key: 'nav.statusGpsWeak' },
  ] as const;

  protected readonly status = computed(() =>
    this.nav.rerouting() || this.nav.state()?.phase === 'offRoute'
      ? 'rerouting'
      : this.nav.state()?.gpsWeak
        ? 'weak'
        : 'navigating',
  );
  protected readonly user = computed<RouteUser | null>(() => {
    const s = this.nav.state();
    const p = this.loc.position();
    if (!p) return null;
    // La position affichée est accrochée au tracé tant qu'on est dessus ; sinon la position brute.
    const on = s && s.phase === 'navigating' && !this.nav.headingOnly();
    return {
      lat: on ? s.snapped[1] : p.lat,
      lon: on ? s.snapped[0] : p.lon,
      accuracyM: p.accuracyM,
      headingDeg: s ? s.headingDeg : (p.headingDeg ?? null),
    };
  });
  protected readonly eco = inject(EcoService).active;
  protected readonly speed = computed(() => this.loc.position()?.speedMps ?? 0);
  protected readonly speedKmh = computed(() => Math.round(this.speed() * 3.6));
  protected readonly step = computed(() => {
    const s = this.nav.state();
    return s ? (this.nav.route()?.steps[s.nextStep] ?? null) : null;
  });
  protected readonly rotation = computed(() => {
    const d = this.nav.direct();
    if (this.nav.headingOnly() && d) return d.bearingDeg - (this.nav.state()?.headingDeg ?? 0);
    const st = this.step();
    return st ? arrowRotation(st) : 0;
  });
  protected readonly instruction = computed(() => {
    if (this.nav.headingOnly()) return this.nav.dest()?.name ?? '';
    const st = this.step();
    if (!st) return '';
    // « Vous êtes arrivé » serait faux tant qu'il reste du chemin.
    if (st.kind === 'arrive' && (this.nav.state()?.distToNextM ?? 0) > 30) return this.t.translate('nav.destination');
    const i = maneuverInstruction(st);
    return this.t.translate(i.key, i.params);
  });
  protected readonly distNext = computed(() => this.dist(this.directM() ?? this.nav.state()?.distToNextM ?? 0));
  protected readonly remainingDist = computed(() => this.dist(this.directM() ?? this.nav.state()?.remainingM ?? 0));
  /** Au cap : distance directe, car le tracé n'est plus suivi. */
  private readonly directM = computed(() => (this.nav.headingOnly() ? this.nav.direct()?.distanceM : undefined));
  protected readonly remainingTime = computed(() => {
    const { h, m } = splitDuration(this.nav.state()?.remainingS ?? 0);
    const txt = h > 0 ? this.t.translate('nav.hours', { h, m }) : this.t.translate('nav.minutes', { n: m });
    return (this.nav.route()?.estimated ? '~' : '') + txt;
  });
  protected readonly eta = computed(() => etaClock(this.now.now(), this.nav.state()?.remainingS ?? 0));
  protected readonly progress = computed(() => {
    const r = this.nav.route();
    const s = this.nav.state();
    return r && s && r.distanceM > 0
      ? Math.min(100, Math.max(0, Math.round((1 - s.remainingM / r.distanceM) * 100)))
      : 0;
  });

  /** Sortie volontaire : l'effet ci-dessous ne doit plus renvoyer vers l'aperçu. */
  private leaving = false;

  constructor() {
    effect(() => {
      const ph = this.nav.phase();
      if (this.leaving) return;
      if (ph === 'arrived') void this.router.navigate(['/arrived', this.lpId()], { replaceUrl: true });
      else if (ph !== 'navigating') void this.router.navigate(['/route', this.lpId()], { replaceUrl: true });
    });
    // Retour du téléphone : sans cet écran, le guidage continuerait en silence et l'arrivée ne s'afficherait jamais.
    inject(DestroyRef).onDestroy(() => {
      this.leaving = true;
      if (this.nav.phase() === 'navigating') this.nav.finish();
    });
  }

  protected recenter(): void {
    this.overview.set(false);
    this.map().recenter();
  }

  protected call(): void {
    const p = this.nav.dest() ?? this.data.byId(this.lpId());
    if (p) this.actions.call(p);
  }

  protected finish(): void {
    this.leaving = true;
    this.nav.finish();
    void this.router.navigate(['/pharmacy', this.lpId()], { replaceUrl: true });
  }

  private dist(m: number): string {
    return formatDistance(m, this.settings.all().units, this.settings.all().lang);
  }
}
