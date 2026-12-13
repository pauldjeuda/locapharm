import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Router } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { DataService } from '../../core/data/data.service';
import { FavoritesService } from '../../core/data/favorites.service';
import { PharmacyView } from '../../core/data/pharmacy-view';
import { haversineM } from '../../core/geo/geo';
import { LocationService } from '../../core/location/location.service';
import { ActionsService } from '../../core/system/actions.service';
import { EmergencyService } from '../../core/system/emergency.service';
import { LpButton } from '../../shared/ui/lp-button';
import { LpEmptyState } from '../../shared/ui/lp-empty-state';
import { LpIcon } from '../../shared/ui/lp-icon';
import { LpStatusBadge } from '../../shared/ui/lp-status-badge';
import { LpDatePipe, LpDistancePipe } from '../../shared/pipes/format.pipes';
import { LpSwipeRow } from '../../shared/ui/lp-swipe-row';
import { LpTopBar } from '../../shared/ui/lp-top-bar';

@Component({
  selector: 'lp-favorites-page',
  imports: [
    LpTopBar,
    LpEmptyState,
    LpButton,
    LpIcon,
    LpStatusBadge,
    LpSwipeRow,
    LpDatePipe,
    LpDistancePipe,
    TranslocoPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'ion-page' },
  template: `
    <div class="lp-scroll lp-scroll-pad">
      <lp-top-bar (emergencyPressed)="emergency.open.set(true)" />
      <div class="mx-auto max-w-[560px] px-5">
        <p class="text-[12px] font-semibold uppercase tracking-[0.12em] text-brand-deep dark:text-lp-sage">
          {{ 'favorites.kicker' | transloco }}
        </p>
        <div class="mt-1 flex items-baseline justify-between gap-3">
          <h1 class="font-syne text-[32px] font-extrabold uppercase leading-9 tracking-tight">
            {{ 'favorites.title' | transloco }}
          </h1>
          @if (items().length > 0) {
            <span class="flex-none rounded-full bg-brand-lime px-3 py-1 text-[13px] font-semibold text-brand-ink">
              {{ (items().length === 1 ? 'favorites.chip1' : 'favorites.chip') | transloco: { count: items().length } }}
            </span>
          }
        </div>
        <p class="mb-5 mt-3 text-[15px] leading-6 text-lp-muted">{{ 'favorites.subtitle' | transloco }}</p>
        <div class="flex flex-col gap-4">
          @for (it of items(); track it.p.lpId; let first = $first) {
            <lp-swipe-row (remove)="favs.remove(it.p)">
              <article class="p-4">
                <div class="flex items-start justify-between gap-3">
                  <button
                    type="button"
                    class="min-w-0 flex-1 text-left"
                    [attr.aria-label]="'a11y.openPharmacy' | transloco: { name: it.p.name }"
                    (click)="open(it.p.lpId)"
                  >
                    <span class="block font-syne text-[18px] font-bold leading-6 lp-wrap">{{ it.p.name }}</span>
                    @if (place(it.p)) {
                      <span class="mt-0.5 flex items-start gap-1 text-[14px] leading-5 text-lp-muted">
                        <lp-icon name="location-outline" [size]="14" class="mt-[3px] flex-none text-brand-deep" />
                        <span class="lp-wrap">{{ place(it.p) }}</span>
                      </span>
                    }
                  </button>
                  <lp-status-badge class="flex-none" [status]="it.status" />
                </div>
                <div class="mt-3 flex items-center justify-between gap-3">
                  <div class="flex items-center gap-2">
                    <span class="tabular text-[20px] font-semibold">{{ it.distanceM | lpDistance }}</span>
                    @if (it.distanceM < 8000) {
                      <span class="text-lp-line" aria-hidden="true">•</span>
                      <span class="text-[14px] text-lp-muted">{{
                        'favorites.walk' | transloco: { min: walkMin(it.distanceM) }
                      }}</span>
                    }
                  </div>
                  <div class="flex flex-none gap-2">
                    <button
                      type="button"
                      class="flex h-12 w-12 items-center justify-center rounded-full bg-lp-chip text-lp-fg shadow-sm active:scale-95"
                      [attr.aria-label]="'a11y.callPharmacy' | transloco: { name: it.p.name }"
                      (click)="actions.call(it.p)"
                    >
                      <lp-icon name="call" [size]="20" />
                    </button>
                    <button
                      type="button"
                      class="flex h-12 w-12 items-center justify-center rounded-full bg-lp-ink text-lp-onink shadow-sm active:scale-95"
                      [attr.aria-label]="'a11y.directionsTo' | transloco: { name: it.p.name }"
                      (click)="actions.directions(it.p)"
                    >
                      <lp-icon name="arrow-forward" [size]="20" class="-rotate-45" />
                    </button>
                  </div>
                </div>
                @if (!it.live) {
                  <p class="mt-2 text-[12px] text-lp-muted">
                    {{ 'favorites.outdated' | transloco: { date: (it.addedMs | lpDate) } }}
                  </p>
                }
                @if (first) {
                  <p class="mt-2 flex items-center gap-1 text-[12px] font-semibold text-lp-muted">
                    <lp-icon name="arrow-back" [size]="14" />{{ 'favorites.swipeLabel' | transloco }}
                  </p>
                }
              </article>
            </lp-swipe-row>
          } @empty {
            <lp-empty-state
              icon="heart-outline"
              [title]="'favorites.emptyTitle' | transloco"
              [text]="'favorites.emptyText' | transloco"
            />
            <lp-button variant="primary" (pressed)="find()">{{ 'favorites.findOne' | transloco }}</lp-button>
          }
        </div>
        @if (items().length > 0) {
          <div class="mt-5 flex items-center gap-3 rounded-3xl bg-lp-chip/60 p-4">
            <span
              class="flex h-10 w-10 flex-none items-center justify-center rounded-full bg-brand-lime text-brand-ink"
            >
              <lp-icon name="flash-outline" [size]="22" />
            </span>
            <div class="min-w-0">
              <p class="text-[15px] font-semibold">{{ 'favorites.offlineTitle' | transloco }}</p>
              <p class="text-[14px] leading-5 text-lp-muted">
                {{
                  (items().length === 1 ? 'favorites.offlineText1' : 'favorites.offlineText')
                    | transloco: { count: items().length }
                }}
              </p>
            </div>
          </div>
        }
      </div>
    </div>
  `,
})
export class FavoritesPage {
  protected readonly favs = inject(FavoritesService);
  protected readonly actions = inject(ActionsService);
  protected readonly emergency = inject(EmergencyService);
  private readonly data = inject(DataService);
  private readonly view = inject(PharmacyView);
  private readonly loc = inject(LocationService);
  private readonly router = inject(Router);

  /** Fiche à jour si elle existe encore dans les données, sinon copie enregistrée (statut « à confirmer »). */
  protected readonly items = computed(() => {
    const o = this.loc.distanceOrigin();
    return this.favs.list().map((f) => {
      const live = this.data.byId(f.lpId);
      const p = live ?? f.snapshot;
      const status = (live && this.view.status(live)) || { kind: 'a_confirmer' as const, reason: 'no_hours' as const };
      return {
        p,
        distanceM: haversineM(o.lat, o.lon, p.lat, p.lon),
        status,
        otherBank: false,
        live: !!live,
        addedMs: f.addedMs,
      };
    });
  });

  protected place(p: { quartier?: string | null; landmark?: string | null }): string {
    return [p.quartier, p.landmark].filter(Boolean).join(', ');
  }
  /** Estimation à vol d'oiseau à 4,8 km/h, toujours affichée avec « ~ ». */
  protected walkMin(distanceM: number): number {
    return Math.max(1, Math.round(distanceM / 80));
  }
  protected open(id: string): void {
    void this.router.navigate(['/pharmacy', id]);
  }
  protected find(): void {
    void this.router.navigateByUrl('/search');
  }
}
