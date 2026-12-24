import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { DataService } from '../../core/data/data.service';
import { FavoritesService } from '../../core/data/favorites.service';
import { formatDistance } from '../../core/geo/geo';
import { LocationService } from '../../core/location/location.service';
import { etaClock, splitDuration } from '../../core/nav/format';
import { NavigationService } from '../../core/nav/navigation.service';
import { RoutingConsent } from '../../core/nav/routing-consent';
import type { Route, TravelMode } from '../../core/nav/route';
import { ActionsService } from '../../core/system/actions.service';
import { FeaturesService } from '../../core/system/features.service';
import { DialogService } from '../../core/system/dialog.service';
import { NowService } from '../../core/system/now.service';
import { PlatformService } from '../../core/system/platform.service';
import { EcoService } from '../../core/system/eco.service';
import { SettingsService } from '../../core/system/settings.service';
import { ThemeService } from '../../core/system/theme.service';
import { LpSheetHandle } from '../../shared/directives/sheet-handle';
import { LpBanner } from '../../shared/ui/lp-banner';
import { LpIcon } from '../../shared/ui/lp-icon';
import { LpRouteMap } from '../../shared/ui/lp-route-map';
import type { RouteUser } from '../../shared/ui/route-camera';

const MODES: readonly { id: TravelMode; key: string; icon: string }[] = [
  { id: 'foot', key: 'nav.modeFoot', icon: 'walk' },
  { id: 'moto', key: 'nav.modeMoto', icon: 'moto' },
  { id: 'car', key: 'nav.modeCar', icon: 'car' },
];

/** Aperçu de l'itinéraire : tracé réel depuis la position de l'utilisateur, modes, durées, alternatives. */
@Component({
  selector: 'lp-route-page',
  imports: [LpRouteMap, LpIcon, LpBanner, LpSheetHandle, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'ion-page' },
  templateUrl: './route.page.html',
})
export class RoutePage {
  readonly lpId = input.required<string>();
  protected readonly nav = inject(NavigationService);
  protected readonly theme = inject(ThemeService);
  protected readonly features = inject(FeaturesService);
  private readonly consent = inject(RoutingConsent);
  private readonly data = inject(DataService);
  private readonly favs = inject(FavoritesService);
  private readonly loc = inject(LocationService);
  private readonly actions = inject(ActionsService);
  private readonly platform = inject(PlatformService);
  private readonly dialog = inject(DialogService);
  private readonly settings = inject(SettingsService);
  private readonly now = inject(NowService);
  private readonly router = inject(Router);
  private readonly t = inject(TranslocoService);

  protected readonly modes = MODES;
  protected readonly eco = inject(EcoService).active;
  protected readonly mapFailed = signal(false);
  protected readonly compact = signal(false);
  /** Hauteur réelle de la feuille : le tracé est cadré dans la zone de carte restée visible. */
  protected readonly sheetH = signal(360);
  private readonly sheet = viewChild<ElementRef<HTMLElement>>('sheet');
  protected readonly pharmacy = computed(
    // Un favori retiré des données garde sa copie : l'itinéraire reste possible.
    () => this.data.byId(this.lpId()) ?? this.favs.list().find((f) => f.lpId === this.lpId())?.snapshot,
  );
  protected readonly dest = computed(() => this.pharmacy() ?? null);
  protected readonly route = this.nav.route;
  protected readonly hasPosition = computed(() => !!this.loc.position());
  protected readonly needsConsent = computed(() => this.hasPosition() && !this.nav.consented() && !this.nav.route());
  protected readonly user = computed<RouteUser | null>(() => {
    const p = this.loc.position();
    return p ? { lat: p.lat, lon: p.lon, accuracyM: p.accuracyM, headingDeg: p.headingDeg ?? null } : null;
  });
  /** « ± 800 m » : annoncé plutôt que de laisser croire à un départ exact. */
  protected readonly imprecision = computed(() => {
    const m = this.loc.imprecision();
    return m === null ? null : this.distance(m);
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
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const el = this.sheet()?.nativeElement;
      if (!el) return;
      const ro = new ResizeObserver(() => this.sheetH.set(Math.round(el.getBoundingClientRect().height)));
      ro.observe(el);
      destroyRef.onDestroy(() => ro.disconnect());
    });
    inject(DestroyRef).onDestroy(() => this.nav.leave());
  }

  protected chip(m: TravelMode): string {
    const r = this.nav.plan()[m]?.[0];
    if (!r) return '–';
    return (r.estimated ? '~' : '') + this.duration(r);
  }

  /** Les puces n'affichent que l'icône et la durée : le nom du mode reste lu par les lecteurs d'écran. */
  protected modeLabel(m: { key: string; id: TravelMode }): string {
    return `${this.t.translate(m.key)} ${this.chip(m.id)}`;
  }

  protected duration(r: Route): string {
    const { h, m } = splitDuration(r.durationS);
    return h > 0 ? this.t.translate('nav.hours', { h, m }) : this.t.translate('nav.minutes', { n: m });
  }

  protected distance(m: number): string {
    return formatDistance(m, this.settings.all().units, this.settings.all().lang);
  }

  protected eta(r: Route): string {
    return etaClock((this.now.now$(), this.now.now()), r.durationS);
  }

  protected async askConsent(): Promise<void> {
    const ok = await this.dialog.confirm({
      title: this.t.translate('nav.consentTitle'),
      text: this.t.translate('nav.consentText', { service: this.consent.service }),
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

  /** Écart de durée par rapport à l'itinéraire le plus rapide. */
  protected extra(r: Route): string {
    const best = this.nav.routes()[0];
    if (!best) return '';
    const d = Math.max(0, Math.round((r.durationS - best.durationS) / 60));
    return d > 0 ? `+${d} min` : '';
  }

  /** Itinéraire touché directement sur la carte. */
  protected pickRoute(id: string): void {
    const i = this.nav.routes().findIndex((r) => r.id === id);
    if (i >= 0) this.nav.alt.set(i);
  }

  protected share(): void {
    const p = this.pharmacy();
    if (p) void this.actions.share(p);
  }

  protected external(): void {
    const p = this.pharmacy();
    if (p) void this.platform.openDirections(p);
  }

  /** Retour à l'écran d'où l'on vient (carte, favoris, fiche), pas toujours à la fiche. */
  protected back(): void {
    if (history.length > 1) history.back();
    else void this.router.navigate(['/pharmacy', this.lpId()], { replaceUrl: true });
  }
}
