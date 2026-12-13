import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { DataService } from '../../core/data/data.service';
import { PharmacyView } from '../../core/data/pharmacy-view';
import { CITY_NAMES, haversineM } from '../../core/geo/geo';
import { LocationService } from '../../core/location/location.service';
import { CITY_IDS, type CityId, type Coverage } from '../../core/models/types';
import { ActionsService } from '../../core/system/actions.service';
import { EmergencyService } from '../../core/system/emergency.service';
import { NowService } from '../../core/system/now.service';
import { LpDatePipe } from '../../shared/pipes/format.pipes';
import { LpDataStatus } from '../../shared/ui/lp-data-status';
import { LpBanner } from '../../shared/ui/lp-banner';
import { LpChip } from '../../shared/ui/lp-chip';
import { LpEmptyState } from '../../shared/ui/lp-empty-state';
import { LpPharmacyRow } from '../../shared/ui/lp-pharmacy-row';
import { LpTopBar } from '../../shared/ui/lp-top-bar';

/**
 * Trois états : gardes actives, gardes inconnues (aucune couverture publiée pour la ville), liste expirée.
 * Aucune garde n'est jamais déduite ni inventée.
 */
@Component({
  selector: 'lp-duty-page',
  imports: [LpDataStatus, LpTopBar, LpChip, LpBanner, LpEmptyState, LpPharmacyRow, LpDatePipe, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'ion-page' },
  template: `
    <div class="lp-scroll lp-scroll-pad">
      <lp-top-bar [title]="'duty.title' | transloco" (emergencyPressed)="emergency.open.set(true)" />
      <div class="mx-auto max-w-[560px] px-5">
        <lp-data-status class="mb-4 block" />
        <div class="mb-4 flex gap-2" role="group" [attr.aria-label]="'duty.city' | transloco">
          @for (c of cities; track c) {
            <lp-chip [selected]="city() === c" (toggled)="city.set(c)">{{ names[c] }}</lp-chip>
          }
        </div>
        @switch (state()) {
          @case ('unknown') {
            <lp-empty-state
              icon="time-outline"
              [title]="'duty.unknownTitle' | transloco"
              [text]="'duty.unknownText' | transloco"
            />
            <p class="mt-3 text-center text-[12px] text-lp-muted">{{ 'duty.unknownHint' | transloco }}</p>
          }
          @case ('expired') {
            <lp-empty-state
              icon="time-outline"
              [title]="'duty.expiredTitle' | transloco"
              [text]="'duty.expiredText' | transloco: { date: (lastEnd() | lpDate) }"
            />
          }
          @default {
            @if (active(); as c) {
              <lp-banner tone="info"
                >{{ 'duty.sourceBanner' | transloco: { source: c.source.name } }} ·
                {{ 'duty.period' | transloco: { from: (c.start | lpDate), to: (c.end | lpDate) } }}</lp-banner
              >
            }
            <p class="my-3 text-[12px] font-semibold uppercase tracking-[0.12em] text-lp-muted">
              {{ 'duty.count' | transloco: { count: items().length } }}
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
              <lp-empty-state icon="medkit-outline" [title]="'duty.emptyNow' | transloco" />
            }
          }
        }
      </div>
    </div>
  `,
})
export class DutyPage {
  protected readonly actions = inject(ActionsService);
  protected readonly emergency = inject(EmergencyService);
  private readonly data = inject(DataService);
  private readonly loc = inject(LocationService);
  private readonly view = inject(PharmacyView);
  private readonly now = inject(NowService);
  private readonly router = inject(Router);
  protected readonly cities = CITY_IDS;
  protected readonly names = CITY_NAMES;
  protected readonly city = signal<CityId>(this.loc.city());

  private readonly cityCoverages = computed(() => this.data.data().coverages.filter((c) => c.city === this.city()));
  protected readonly active = computed<Coverage | undefined>(() => {
    const t = this.now.now$();
    return this.cityCoverages().find((c) => Date.parse(c.start) <= t && t < Date.parse(c.end));
  });
  protected readonly lastEnd = computed(() => Math.max(0, ...this.cityCoverages().map((c) => Date.parse(c.end))));
  protected readonly state = computed<'unknown' | 'expired' | 'active'>(() => {
    if (this.cityCoverages().length === 0) return 'unknown';
    return this.active() ? 'active' : 'expired';
  });
  protected readonly items = computed(() => {
    const cov = this.active();
    if (!cov) return [];
    const o = this.loc.distanceOrigin();
    const ids = new Set(
      this.data
        .data()
        .duties.filter((d) => d.coverageId === cov.id)
        .map((d) => d.lpId),
    );
    return this.data
      .pharmacies()
      .filter((p) => ids.has(p.lpId))
      .map((p) => ({
        p,
        distanceM: haversineM(o.lat, o.lon, p.lat, p.lon),
        status: this.view.status(p) ?? { kind: 'a_confirmer' as const, reason: 'no_hours' as const },
        otherBank: false,
      }))
      .sort((a, b) => a.distanceM - b.distanceM);
  });

  protected open(id: string): void {
    void this.router.navigate(['/pharmacy', id]);
  }
}
