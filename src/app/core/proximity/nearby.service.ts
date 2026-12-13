import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { DataService } from '../data/data.service';
import { LocationService } from '../location/location.service';
import { OsmHoursEvaluator } from '../status/hours';
import { NowService } from '../system/now.service';
import { SettingsService } from '../system/settings.service';
import { haversineM } from '../geo/geo';
import { DEFAULT_FILTERS, selectNearby, type Filters, type ListItem, type NearbyResult } from './select';

const KEY = 'lp.filters';

/** Filtres + résultat de proximité partagés par la carte, la liste et la feuille de filtres. */
@Injectable({ providedIn: 'root' })
export class NearbyService {
  private readonly data = inject(DataService);
  private readonly loc = inject(LocationService);
  private readonly now = inject(NowService);
  private readonly settings = inject(SettingsService);

  readonly filters = signal<Filters>(this.read());
  readonly hours = computed(() => new OsmHoursEvaluator(this.data.isHoliday()));

  readonly result = computed(() =>
    this.fromMyPosition(
      selectNearby(
        this.data.index(),
        this.loc.origin(),
        this.now.now$(),
        {
          coverages: this.data.data().coverages,
          duties: this.data.data().duties,
          hours: this.hours(),
          isHoliday: this.data.isHoliday(),
        },
        this.filters(),
      ),
    ),
  );

  constructor() {
    effect(() => {
      try {
        localStorage.setItem(KEY, JSON.stringify(this.filters()));
      } catch {
        /* sans importance */
      }
    });
  }

  /** La zone consultée choisit les résultats ; les distances affichées partent toujours de ma position réelle. */
  private fromMyPosition(r: NearbyResult): NearbyResult {
    const o = this.loc.distanceOrigin();
    const area = this.loc.origin();
    if (o.lat === area.lat && o.lon === area.lon) return r;
    const re = (l: ListItem[]): ListItem[] => {
      const m = l.map((it) => ({ ...it, distanceM: haversineM(o.lat, o.lon, it.p.lat, it.p.lon) }));
      return this.filters().sort === 'distance' ? m.sort((a, b) => a.distanceM - b.distanceM) : m;
    };
    return { ...r, items: re(r.items), outOfRadius: re(r.outOfRadius) };
  }

  private read(): Filters {
    const base = { ...DEFAULT_FILTERS, radiusKm: this.settings.all().radiusKm };
    try {
      const j = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Filters> | null;
      return j ? { ...base, ...j } : base;
    } catch {
      return base;
    }
  }

  patch(p: Partial<Filters>): void {
    this.filters.update((f) => ({ ...f, ...p }));
  }

  /** Puces : « Toutes » vide la sélection ; les autres s'ajoutent ou se retirent (OU). */
  toggleStatus(s: Filters['statuses'][number]): void {
    this.filters.update((f) => ({
      ...f,
      statuses: f.statuses.includes(s) ? f.statuses.filter((x) => x !== s) : [...f.statuses, s],
    }));
  }

  reset(): void {
    this.filters.set({ ...DEFAULT_FILTERS, radiusKm: this.settings.all().radiusKm });
  }
}
