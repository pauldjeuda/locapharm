import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Router } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { DataService } from '../../core/data/data.service';
import { FavoritesService } from '../../core/data/favorites.service';
import { toPharmacyView } from '../../core/data/to-pharmacy-view';
import { PharmacyView } from '../../core/data/pharmacy-view';
import { CITY_NAMES, haversineM } from '../../core/geo/geo';
import { MapFocus } from '../../core/map/map-focus';
import { LocationService } from '../../core/location/location.service';
import { ActionsService } from '../../core/system/actions.service';
import { PlatformService } from '../../core/system/platform.service';
import { ThemeService } from '../../core/system/theme.service';
import { LpDatePipe, LpDateYearPipe, LpDistancePipe, LpStatusDetailPipe } from '../../shared/pipes/format.pipes';
import { LpBanner } from '../../shared/ui/lp-banner';
import { LpEmptyState } from '../../shared/ui/lp-empty-state';
import { LpIcon } from '../../shared/ui/lp-icon';
import { LpMap } from '../../shared/ui/lp-map';
import { LpStatusBadge } from '../../shared/ui/lp-status-badge';
import { LpTopBar } from '../../shared/ui/lp-top-bar';
import { LpLongPress } from '../../shared/directives/long-press';

@Component({
  selector: 'lp-pharmacy-page',
  imports: [
    LpTopBar,
    LpStatusBadge,
    LpBanner,
    LpIcon,
    LpEmptyState,
    LpMap,
    LpDatePipe,
    LpDateYearPipe,
    LpDistancePipe,
    LpStatusDetailPipe,
    LpLongPress,
    TranslocoPipe,
    NgTemplateOutlet,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'ion-page' },
  templateUrl: './pharmacy.page.html',
})
export class PharmacyPage {
  /** Paramètre de route (withComponentInputBinding). */
  readonly lpId = input.required<string>();
  protected readonly actions = inject(ActionsService);
  protected readonly favs = inject(FavoritesService);
  protected readonly theme = inject(ThemeService);
  private readonly data = inject(DataService);
  private readonly view = inject(PharmacyView);
  private readonly loc = inject(LocationService);
  private readonly router = inject(Router);
  private readonly platform = inject(PlatformService);
  private readonly focus = inject(MapFocus);

  protected readonly p = computed(
    () => this.data.byId(this.lpId()) ?? this.favs.list().find((f) => f.lpId === this.lpId())?.snapshot,
  );
  protected readonly inData = computed(() => !!this.data.byId(this.lpId()));
  protected readonly status = computed(() => {
    const p = this.p();
    return p && this.inData() ? this.view.status(p) : null;
  });
  protected readonly distanceM = computed(() => {
    const p = this.p();
    const o = this.loc.distanceOrigin();
    return p && o ? haversineM(o.lat, o.lon, p.lat, p.lon) : null;
  });
  protected readonly vm = computed(() => {
    const p = this.p();
    return p ? toPharmacyView(p, { status: this.status(), distanceM: this.distanceM() }) : null;
  });
  protected readonly addressLine = computed(() => {
    const line = this.vm()?.addressLine ?? '';
    const city = this.cityName();
    const parts = line.split(',').map((s) => s.trim());
    const hasCity = parts.some((s) => s.toLowerCase() === city.toLowerCase());
    return [line, hasCity ? '' : city].filter((s) => !!s).join(', ');
  });
  protected readonly isFav = computed(() => this.favs.ids().has(this.lpId()));
  protected readonly miniItems = computed(() => {
    const p = this.p();
    const s = this.status();
    return p && s ? [{ p, distanceM: 0, status: s, otherBank: false }] : [];
  });
  protected readonly miniCenter = computed(() => {
    const p = this.p();
    return p ? { lat: p.lat, lon: p.lon } : this.loc.origin();
  });

  protected readonly cityName = computed(() => CITY_NAMES[this.p()?.city ?? 'douala'] ?? '');

  /** Origine et date réelles de la fiche : elles remplacent une « dernière vérification » qui n'a pas eu lieu. */
  protected readonly source = computed(() => {
    const list = this.p()?.sources ?? [];
    const at = Math.max(...list.map((s) => Date.parse(s.retrievedAt)));
    return Number.isFinite(at) ? { name: list.map((s) => s.name).join(', '), at } : null;
  });

  protected openSite(url: string): void {
    void this.platform.openUrl(url);
  }
  protected siteLabel(url: string): string {
    return url.replace(/^https?:\/\/(www\.)?/, '');
  }

  protected viewOnMap(): void {
    this.focus.lpId.set(this.lpId());
    void this.router.navigateByUrl('/tabs/map');
  }

  protected back(): void {
    if (history.length > 1) history.back();
    else void this.router.navigateByUrl('/tabs/map');
  }
  protected toggleFavorite(): void {
    const p = this.p();
    if (p) void this.favs.toggle(p);
  }
  protected report(): void {
    void this.router.navigate(['/report', this.lpId()]);
  }
}
