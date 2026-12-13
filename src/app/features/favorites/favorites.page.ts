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
import { LpDatePipe } from '../../shared/pipes/format.pipes';
import { LpButton } from '../../shared/ui/lp-button';
import { LpEmptyState } from '../../shared/ui/lp-empty-state';
import { LpPharmacyRow } from '../../shared/ui/lp-pharmacy-row';
import { LpSwipeRow } from '../../shared/ui/lp-swipe-row';
import { LpTopBar } from '../../shared/ui/lp-top-bar';

@Component({
  selector: 'lp-favorites-page',
  imports: [LpTopBar, LpEmptyState, LpButton, LpPharmacyRow, LpSwipeRow, LpDatePipe, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'ion-page' },
  template: `
    <div class="lp-scroll lp-scroll-pad">
      <lp-top-bar [title]="'favorites.title' | transloco" (emergencyPressed)="emergency.open.set(true)" />
      <div class="mx-auto max-w-[560px] px-5">
        <p class="text-[12px] font-semibold uppercase tracking-[0.12em] text-lp-muted">
          {{ 'favorites.kicker' | transloco }}
        </p>
        <p class="mb-4 mt-1 text-[14px] text-lp-muted">{{ 'favorites.subtitle' | transloco }}</p>
        @for (it of items(); track it.p.lpId) {
          <lp-swipe-row (remove)="favs.remove(it.p)">
            <lp-pharmacy-row
              [item]="it"
              (activate)="open(it.p.lpId)"
              (call)="actions.call(it.p)"
              (copyPhone)="actions.copyFirst(it.p)"
              (directions)="actions.directions(it.p)"
            />
          </lp-swipe-row>
          @if (!it.live) {
            <p class="pb-2 text-[12px] text-lp-muted">
              {{ 'favorites.outdated' | transloco: { date: (it.addedMs | lpDate) } }}
            </p>
          }
        } @empty {
          <lp-empty-state
            icon="heart-outline"
            [title]="'favorites.emptyTitle' | transloco"
            [text]="'favorites.emptyText' | transloco"
          />
          <div class="mt-4">
            <lp-button variant="primary" (pressed)="find()">{{ 'favorites.findOne' | transloco }}</lp-button>
          </div>
        }
        @if (items().length > 0) {
          <p class="py-4 text-center text-[12px] text-lp-muted">
            {{ 'favorites.swipeHint' | transloco }} · {{ 'favorites.offlineNote' | transloco }}
          </p>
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
    const o = this.loc.origin();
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

  protected open(id: string): void {
    void this.router.navigate(['/pharmacy', id]);
  }
  protected find(): void {
    void this.router.navigateByUrl('/search');
  }
}
