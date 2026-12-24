import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { DataService } from '../data/data.service';
import { LocationService } from '../location/location.service';
import { OsmHoursEvaluator } from '../status/hours';
import { NowService } from '../system/now.service';
import { SettingsService } from '../system/settings.service';
import { haversineM } from '../geo/geo';
import { resolveStatus } from '../status/status';
import {
  DEFAULT_FILTERS,
  selectNearby,
  type Filters,
  type ListItem,
  type NearbyResult,
  type StatusFilter,
} from './select';

const KEY = 'lp.filters';
/** Part minimale de fiches renseignées pour proposer un filtre d'horaires : en dessous, il cacherait des pharmacies ouvertes. */
const MIN_HOURS_SHARE = 0.5;

/** Filtres + résultat de proximité partagés par la carte, la liste et la feuille de filtres. */
@Injectable({ providedIn: 'root' })
export class NearbyService {
  private readonly data = inject(DataService);
  private readonly loc = inject(LocationService);
  private readonly now = inject(NowService);
  private readonly settings = inject(SettingsService);

  private readonly chosen = signal<Filters>(this.read());
  /** Filtres réellement appliqués : un filtre mémorisé qui n'est plus proposé ne doit pas vider la liste en silence. */
  readonly filters = computed<Filters>(() => {
    const f = this.chosen();
    const offered = this.availableStatuses();
    return f.statuses.every((s) => offered.has(s)) ? f : { ...f, statuses: f.statuses.filter((s) => offered.has(s)) };
  });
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

  /**
   * Puces et filtres proposés : seulement ceux qui ont au moins une fiche dans la ville consultée
   * (gardes actives), et les horaires seulement si la moitié des fiches au moins en ont de lisibles.
   */
  readonly availableStatuses = computed<ReadonlySet<StatusFilter>>(() => {
    const city = this.loc.city();
    const now = this.now.now$();
    const d = this.data.data();
    const hours = this.hours();
    const out = new Set<StatusFilter>();
    let total = 0;
    let readable = 0;
    let h24 = false;
    for (const p of this.data.pharmacies()) {
      if (p.city !== city) continue;
      total++;
      if (p.openingHours?.replace(/\s/g, '') === '24/7') h24 = true;
      const s = resolveStatus(p, now, d.coverages, d.duties, hours, this.data.isHoliday());
      if (s?.kind === 'garde') out.add('garde');
      if (s?.kind === 'ouverte' || s?.kind === 'fermee') readable++;
    }
    if (total > 0 && readable / total >= MIN_HOURS_SHARE) {
      out.add('ouverte');
      if (h24) out.add('h24');
    }
    return out;
  });

  /** Le filtre « avec téléphone » n'a de sens que si au moins une fiche de la ville a un numéro. */
  readonly anyPhone = computed(() => {
    const city = this.loc.city();
    return this.data.pharmacies().some((p) => p.city === city && p.phones.length > 0);
  });

  constructor() {
    // Le rayon choisi dans Réglages s'applique tout de suite à la carte (le premier passage ne fait que lire).
    let first = true;
    effect(() => {
      const r = this.settings.all().radiusKm;
      if (first) {
        first = false;
        return;
      }
      untracked(() => this.patch({ radiusKm: r }));
    });
    effect(() => {
      try {
        localStorage.setItem(KEY, JSON.stringify(this.chosen()));
      } catch {
        /* sans importance */
      }
    });
  }

  /**
   * La zone consultée choisit les résultats ; les distances affichées partent toujours de ma position réelle.
   * Position inconnue : aucune distance, tri par nom.
   */
  private fromMyPosition(r: NearbyResult): NearbyResult {
    const o = this.loc.distanceOrigin();
    const byName = (a: ListItem, b: ListItem): number => a.p.name.localeCompare(b.p.name, 'fr');
    const re = (l: ListItem[]): ListItem[] => {
      if (!o) return l.map((it) => ({ ...it, distanceM: null })).sort(byName);
      const m = l.map((it) => ({ ...it, distanceM: haversineM(o.lat, o.lon, it.p.lat, it.p.lon) }));
      return this.filters().sort === 'distance' ? m.sort((a, b) => (a.distanceM ?? 0) - (b.distanceM ?? 0)) : m;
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
    this.chosen.update((f) => ({ ...f, ...p }));
  }

  /** Puces : « Toutes » vide la sélection ; les autres s'ajoutent ou se retirent (OU). */
  toggleStatus(s: Filters['statuses'][number]): void {
    this.chosen.update((f) => ({
      ...f,
      statuses: f.statuses.includes(s) ? f.statuses.filter((x) => x !== s) : [...f.statuses, s],
    }));
  }

  reset(): void {
    this.chosen.set({ ...DEFAULT_FILTERS, radiusKm: this.settings.all().radiusKm });
  }
}
