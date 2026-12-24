import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { DataService } from '../../core/data/data.service';
import { PharmacyView } from '../../core/data/pharmacy-view';
import { haversineM, CITY_NAMES } from '../../core/geo/geo';
import { LocationService } from '../../core/location/location.service';
import { type CityId } from '../../core/models/types';
import { ActionsService } from '../../core/system/actions.service';
import { LpButton } from '../../shared/ui/lp-button';
import { LpChip } from '../../shared/ui/lp-chip';
import { LpEmptyState } from '../../shared/ui/lp-empty-state';
import { LpPharmacyRow } from '../../shared/ui/lp-pharmacy-row';
import { DictationService } from '../../core/system/dictation.service';
import { LpIcon } from '../../shared/ui/lp-icon';
import { LpSearchField } from '../../shared/ui/lp-search-field';
import { LpTopBar } from '../../shared/ui/lp-top-bar';

const RECENT_KEY = 'lp.recent';
const MAX_RECENT = 8;

@Component({
  selector: 'lp-search-page',
  imports: [LpIcon, LpSearchField, LpTopBar, LpPharmacyRow, LpChip, LpEmptyState, LpButton, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'ion-page' },
  template: `
    <div class="lp-scroll">
      <lp-top-bar [back]="true" [emergency]="false" [title]="'search.title' | transloco" (backPressed)="back()" />
      <div class="px-5 pb-3">
        <lp-search-field
          [label]="'search.placeholder' | transloco"
          [placeholder]="'search.placeholder' | transloco"
          [value]="query()"
          (valueChange)="setQuery($event)"
          (submitted)="remember($event)"
        >
          @if (dictation.supported()) {
            <button
              type="button"
              class="flex h-11 w-11 flex-none items-center justify-center rounded-full"
              [class]="dictation.listening() ? 'bg-brand-lime text-brand-ink' : 'text-lp-fg'"
              [attr.aria-label]="'search.mic' | transloco"
              [attr.aria-pressed]="dictation.listening()"
              (click)="dictate()"
            >
              <lp-icon name="mic" [size]="20" />
            </button>
          }
        </lp-search-field>
        @if (micNote()) {
          <p class="mt-2 px-2 text-[13px] text-lp-muted" role="status">{{ micNote() | transloco }}</p>
        }
      </div>
      <div class="px-5 pb-28">
        @if (query().trim() === '') {
          <h2 class="mb-2 text-[12px] font-semibold uppercase tracking-[0.12em] text-lp-muted">
            {{ 'search.cities' | transloco }}
          </h2>
          <div class="mb-6 flex gap-2">
            @for (c of data.cities(); track c) {
              <lp-chip [selected]="loc.city() === c" (toggled)="choose(c)">{{ names[c] }}</lp-chip>
            }
          </div>
          @if (quartiers().length > 0) {
            <h2 class="mb-2 text-[12px] font-semibold uppercase tracking-[0.12em] text-lp-muted">
              {{ 'search.neighborhoods' | transloco: { city: names[loc.city()] } }}
            </h2>
            <div class="mb-6 flex flex-wrap gap-2">
              @for (q of quartiers(); track q) {
                <lp-chip [selected]="false" (toggled)="setQuery(q)">{{ q }}</lp-chip>
              }
            </div>
          }
          @if (recent().length > 0) {
            <div class="mb-2 flex items-center justify-between">
              <h2 class="text-[12px] font-semibold uppercase tracking-[0.12em] text-lp-muted">
                {{ 'search.recent' | transloco }}
              </h2>
              <button type="button" class="min-h-11 px-2 text-[12px] font-semibold underline" (click)="clearRecent()">
                {{ 'search.clearRecent' | transloco }}
              </button>
            </div>
            <div class="flex flex-wrap gap-2">
              @for (r of recent(); track r) {
                <lp-chip [selected]="false" (toggled)="setQuery(r)">{{ r }}</lp-chip>
              }
            </div>
          }
          <p class="mt-6 text-[14px] text-lp-muted">{{ 'search.hint' | transloco }}</p>
        } @else {
          <p class="mb-2 text-[12px] text-lp-muted" aria-live="polite">
            {{ (page().total === 1 ? 'search.results1' : 'search.results') | transloco: { count: page().total } }}
          </p>
          @for (it of items(); track it.p.lpId) {
            <lp-pharmacy-row
              [item]="it"
              (activate)="open(it.p.lpId)"
              (call)="actions.call(it.p)"
              (copyPhone)="actions.copyFirst(it.p)"
              (directions)="actions.directions(it.p)"
            />
          } @empty {
            <lp-empty-state
              icon="search"
              [title]="'search.emptyTitle' | transloco"
              [text]="'search.emptyText' | transloco"
            />
            <div class="mt-4">
              <lp-button variant="outline" (pressed)="missing()">{{ 'search.reportMissing' | transloco }}</lp-button>
            </div>
          }
          @if (page().hasMore) {
            <div class="mt-4">
              <lp-button variant="outline" (pressed)="pages.update((n) => n + 1)">{{
                'search.more' | transloco
              }}</lp-button>
            </div>
          }
        }
      </div>
    </div>
  `,
})
export class SearchPage {
  protected readonly loc = inject(LocationService);
  protected readonly actions = inject(ActionsService);
  protected readonly data = inject(DataService);
  private readonly view = inject(PharmacyView);
  private readonly router = inject(Router);
  protected readonly names = CITY_NAMES;
  protected readonly dictation = inject(DictationService);
  private readonly route = inject(ActivatedRoute);
  protected readonly micNote = signal('');
  protected readonly query = signal('');
  protected readonly pages = signal(1);
  protected readonly recent = signal<string[]>(readRecent());
  protected readonly quartiers = computed(() =>
    [
      ...new Set(
        this.data
          .pharmacies()
          .filter((p) => p.city === this.loc.city() && p.quartier)
          .map((p) => p.quartier as string),
      ),
    ].sort((a, b) => a.localeCompare(b)),
  );

  /** Les pages déjà affichées sont conservées ; « Afficher plus » ajoute 30 résultats. */
  protected readonly page = computed(() => {
    const o = this.loc.origin();
    const dist = (p: { lat: number; lon: number }): number => haversineM(o.lat, o.lon, p.lat, p.lon);
    let merged = this.data.searchIndex().search(this.query(), 0, dist);
    for (let i = 1; i < this.pages(); i++) {
      const next = this.data.searchIndex().search(this.query(), i, dist);
      merged = { hits: [...merged.hits, ...next.hits], total: next.total, hasMore: next.hasMore };
    }
    return merged;
  });
  protected readonly items = computed(() => {
    const o = this.loc.distanceOrigin();
    return this.page().hits.map((h) => ({
      p: h.p,
      distanceM: o ? haversineM(o.lat, o.lon, h.p.lat, h.p.lon) : null,
      status: this.view.status(h.p) ?? { kind: 'a_confirmer' as const, reason: 'no_hours' as const },
      otherBank: false,
    }));
  });

  protected setQuery(q: string): void {
    this.query.set(q);
    this.pages.set(1);
  }

  protected choose(c: CityId): void {
    this.loc.chooseCity(c);
    void this.router.navigateByUrl('/tabs/map');
  }
  constructor() {
    if (this.route.snapshot.queryParamMap.get('voice')) void this.dictate();
  }

  protected async dictate(): Promise<void> {
    if (!this.dictation.supported()) {
      this.micNote.set('search.micUnsupported');
      return;
    }
    this.micNote.set('search.micListening');
    const text = await this.dictation.listen();
    this.micNote.set(text ? '' : 'search.micNone');
    if (text) this.setQuery(text);
  }

  protected open(id: string): void {
    this.remember(this.query());
    void this.router.navigate(['/pharmacy', id]);
  }
  protected back(): void {
    if (history.length > 1) history.back();
    else void this.router.navigateByUrl('/tabs/map');
  }
  protected missing(): void {
    void this.router.navigate(['/report', 'missing'], { queryParams: { q: this.query() } });
  }
  protected remember(q: string): void {
    const v = q.trim();
    if (v.length < 2) return;
    const next = [v, ...this.recent().filter((r) => r !== v)].slice(0, MAX_RECENT);
    this.recent.set(next);
    try {
      localStorage.setItem(RECENT_KEY, JSON.stringify(next));
    } catch {
      /* sans importance */
    }
  }
  protected clearRecent(): void {
    this.recent.set([]);
    localStorage.removeItem(RECENT_KEY);
  }
}

function readRecent(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]') as unknown;
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, MAX_RECENT) : [];
  } catch {
    return [];
  }
}
