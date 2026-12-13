import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { Router } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { DataService } from '../../core/data/data.service';
import { PharmacyView } from '../../core/data/pharmacy-view';
import { CITY_NAMES, haversineM } from '../../core/geo/geo';
import { LocationService } from '../../core/location/location.service';
import { type CityId, type Coverage } from '../../core/models/types';
import { ActionsService } from '../../core/system/actions.service';
import { EmergencyService } from '../../core/system/emergency.service';
import { NowService } from '../../core/system/now.service';
import { LpDatePipe } from '../../shared/pipes/format.pipes';
import { LpDataStatus } from '../../shared/ui/lp-data-status';
import { LpBanner } from '../../shared/ui/lp-banner';
import { LpButton } from '../../shared/ui/lp-button';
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
  imports: [
    NgTemplateOutlet,
    LpButton,
    LpDataStatus,
    LpTopBar,
    LpChip,
    LpBanner,
    LpEmptyState,
    LpPharmacyRow,
    LpDatePipe,
    TranslocoPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'ion-page' },
  template: `
    <div class="lp-scroll lp-scroll-pad">
      <lp-top-bar [title]="'duty.title' | transloco" (emergencyPressed)="emergency.open.set(true)" />
      <div class="mx-auto max-w-[560px] px-5">
        <lp-data-status class="mb-4 block" />
        <div class="mb-4 flex gap-2" role="group" [attr.aria-label]="'duty.city' | transloco">
          @for (c of data.cities(); track c) {
            <lp-chip [selected]="city() === c" (toggled)="city.set(c)">{{ names[c] }}</lp-chip>
          }
        </div>
        @if (active(); as c) {
          @if (items().length > 0) {
            <lp-banner tone="info"
              >{{ 'duty.sourceBanner' | transloco: { source: c.source.name } }} ·
              {{ 'duty.period' | transloco: { from: (c.start | lpDate), to: (c.end | lpDate) } }}</lp-banner
            >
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
            }
          } @else {
            <ng-container *ngTemplateOutlet="none" />
          }
        } @else {
          <ng-container *ngTemplateOutlet="none" />
        }
        <ng-template #none>
          <lp-empty-state icon="time-outline" [title]="'duty.unavailable' | transloco" />
          <div class="mt-4">
            <lp-button variant="outline" (pressed)="toMap()">{{ 'duty.toMap' | transloco }}</lp-button>
          </div>
        </ng-template>
      </div>
    </div>
  `,
})
export class DutyPage {
  protected readonly actions = inject(ActionsService);
  protected readonly emergency = inject(EmergencyService);
  protected readonly data = inject(DataService);
  private readonly loc = inject(LocationService);
  private readonly view = inject(PharmacyView);
  private readonly now = inject(NowService);
  private readonly router = inject(Router);
  protected readonly names = CITY_NAMES;
  protected readonly city = signal<CityId>(this.loc.city());

  private readonly cityCoverages = computed(() => this.data.data().coverages.filter((c) => c.city === this.city()));
  protected readonly active = computed<Coverage | undefined>(() => {
    const t = this.now.now$();
    return this.cityCoverages().find((c) => Date.parse(c.start) <= t && t < Date.parse(c.end));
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
        distanceM: o ? haversineM(o.lat, o.lon, p.lat, p.lon) : null,
        status: this.view.status(p) ?? { kind: 'a_confirmer' as const, reason: 'no_hours' as const },
        otherBank: false,
      }))
      .sort((a, b) => (a.distanceM ?? 0) - (b.distanceM ?? 0) || a.p.name.localeCompare(b.p.name, 'fr'));
  });

  protected toMap(): void {
    void this.router.navigateByUrl('/tabs/map');
  }
  protected open(id: string): void {
    void this.router.navigate(['/pharmacy', id]);
  }
}
