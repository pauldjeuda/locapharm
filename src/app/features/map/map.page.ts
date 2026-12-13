import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { DataService } from '../../core/data/data.service';
import { PharmacyView } from '../../core/data/pharmacy-view';
import type { Detent } from '../../core/gesture/snap';
import { LocationService } from '../../core/location/location.service';
import { NearbyService } from '../../core/proximity/nearby.service';
import { filterCount } from '../../core/proximity/select';
import { ActionsService } from '../../core/system/actions.service';
import { EmergencyService } from '../../core/system/emergency.service';
import { EcoService } from '../../core/system/eco.service';
import { SettingsService } from '../../core/system/settings.service';
import { ThemeService } from '../../core/system/theme.service';
import { LpDatePipe } from '../../shared/pipes/format.pipes';
import { LpDataStatus } from '../../shared/ui/lp-data-status';
import { LpIcon } from '../../shared/ui/lp-icon';
import { LpBanner } from '../../shared/ui/lp-banner';
import { LpButton } from '../../shared/ui/lp-button';
import { LpChip } from '../../shared/ui/lp-chip';
import { LpEmptyState } from '../../shared/ui/lp-empty-state';
import { LpIconButton } from '../../shared/ui/lp-icon-button';
import { LpMap } from '../../shared/ui/lp-map';
import { LpPharmacyRow } from '../../shared/ui/lp-pharmacy-row';
import { LpSkeleton } from '../../shared/ui/lp-skeleton';
import { LpSnapPanel } from '../../shared/ui/lp-snap-panel';
import { LpTopBar } from '../../shared/ui/lp-top-bar';
import { CITY_NAMES } from '../../core/geo/geo';
import { CityPicker } from './city-picker';
import { FiltersSheet } from './filters-sheet';

@Component({
  selector: 'lp-map-page',
  imports: [
    LpMap,
    LpSnapPanel,
    LpPharmacyRow,
    LpChip,
    LpIconButton,
    LpTopBar,
    LpBanner,
    LpButton,
    LpEmptyState,
    LpDataStatus,
    LpIcon,
    LpSkeleton,
    FiltersSheet,
    CityPicker,
    LpDatePipe,
    TranslocoPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'ion-page' },
  templateUrl: './map.page.html',
})
export class MapPage {
  protected readonly data = inject(DataService);
  protected readonly loc = inject(LocationService);
  protected readonly nearby = inject(NearbyService);
  protected readonly actions = inject(ActionsService);
  protected readonly view = inject(PharmacyView);
  private readonly router = inject(Router);
  private readonly settings = inject(SettingsService);
  private readonly emergency = inject(EmergencyService);
  protected readonly theme = inject(ThemeService);

  private readonly tr = inject(TranslocoService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly originLabel = computed(() => {
    this.settings.all();
    const m = this.loc.manual();
    if (!m) return this.tr.translate('map.birdFlight');
    if (this.loc.position()) return `${CITY_NAMES[m.city]} · ${this.tr.translate('map.birdFlight')}`;
    return m.quartier
      ? this.tr.translate('map.usingPlace', { place: m.quartier })
      : this.tr.translate('map.usingCity', { city: CITY_NAMES[m.city] });
  });
  protected readonly tilted = signal(false);
  protected readonly layersOpen = signal(false);
  protected readonly mapTheme = signal<'auto' | 'light' | 'dark'>('auto');
  protected readonly mapDark = computed(() =>
    this.mapTheme() === 'auto' ? this.theme.dark() : this.mapTheme() === 'dark',
  );
  protected readonly layerOptions = [
    { id: 'auto', key: 'map.layerAuto' },
    { id: 'light', key: 'map.layerPlan' },
    { id: 'dark', key: 'map.layerDark' },
  ] as const;
  protected readonly detent = signal<Detent>('peek');
  protected readonly panelH = signal(300);
  protected readonly selectedId = signal<string | null>(null);
  protected readonly filtersOpen = signal(false);
  protected readonly cityOpen = signal(false);
  protected readonly mapFailed = signal(false);
  protected readonly result = this.nearby.result;
  protected readonly count = computed(() => filterCount(this.nearby.filters()));
  protected readonly eco = inject(EcoService).active;
  private readonly allChips = [
    { id: 'garde', key: 'map.chipDuty' },
    { id: 'ouverte', key: 'map.chipOpen' },
    { id: 'h24', key: 'map.chip24' },
  ] as const;
  /** Une puce sans aucune fiche concernée dans la ville n'est pas proposée. */
  protected readonly chips = computed(() => this.allChips.filter((c) => this.nearby.availableStatuses().has(c.id)));
  protected readonly noData = computed(() => this.data.ready() && this.data.pharmacies().length === 0);
  protected readonly user = computed(() => {
    const p = this.loc.position();
    return p && this.loc.usingPosition() ? { lat: p.lat, lon: p.lon, accuracyM: p.accuracyM ?? 0 } : null;
  });
  protected readonly center = computed(() => this.loc.origin());
  protected readonly items = computed(() => this.result().items);
  protected readonly isDutyEmpty = computed(
    () =>
      this.nearby.filters().statuses.includes('garde') &&
      this.result().items.length === 0 &&
      this.result().outOfRadius.length > 0,
  );

  constructor() {
    // Position en direct tant que la carte est ouverte (arrêtée en arrière-plan par LocationService).
    void this.loc.startTracking();
    this.destroyRef.onDestroy(() => this.loc.stopTracking());
  }

  protected pick(id: string): void {
    this.selectedId.set(id);
    if (this.detent() === 'peek') this.detent.set('half');
  }
  protected open(id: string): void {
    void this.router.navigate(['/pharmacy', id]);
  }
  protected search(): void {
    void this.router.navigateByUrl('/search');
  }
  protected voice(): void {
    void this.router.navigate(['/search'], { queryParams: { voice: 1 } });
  }
  protected openEmergency(): void {
    this.emergency.open.set(true);
  }
  protected recenter(): void {
    this.loc.useMyPosition();
  }
  protected widen(): void {
    this.nearby.patch({ radiusKm: Math.min(20, this.nearby.filters().radiusKm * 2) });
  }
  protected retry(): void {
    void this.data.refresh(true);
  }
}
