import { ChangeDetectionStrategy, Component, computed, inject, model } from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { type StatusFilter } from '../../core/proximity/select';
import { SettingsService } from '../../core/system/settings.service';
import { LocationService } from '../../core/location/location.service';
import { NearbyService } from '../../core/proximity/nearby.service';
import { LpButton } from '../../shared/ui/lp-button';
import { LpChip } from '../../shared/ui/lp-chip';
import { LpSegmented } from '../../shared/ui/lp-segmented';
import { LpSheet } from '../../shared/ui/lp-sheet';
import { LpSlider } from '../../shared/ui/lp-slider';
import { LpToggle } from '../../shared/ui/lp-toggle';

@Component({
  selector: 'lp-filters-sheet',
  imports: [LpSheet, LpChip, LpSlider, LpSegmented, LpToggle, LpButton, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <lp-sheet
      [open]="open()"
      (openChange)="open.set($event)"
      [label]="'filters.title' | transloco"
      [kicker]="'filters.kicker' | transloco"
    >
      <div class="flex flex-col gap-6 pb-2">
        <section>
          <h3 class="mb-2 text-[12px] font-semibold uppercase tracking-[0.12em] text-lp-muted">
            {{ 'filters.radius' | transloco }}
          </h3>
          <div class="mb-1 font-syne text-[24px] font-bold tabular">
            {{ 'filters.radiusValue' | transloco: { km: f().radiusKm } }}
          </div>
          <lp-slider
            [min]="1"
            [max]="20"
            [step]="1"
            [label]="'filters.radiusLabel' | transloco"
            [value]="f().radiusKm"
            (valueChange)="nearby.patch({ radiusKm: $event })"
          />
        </section>
        @if (statuses().length > 0) {
          <section>
            <h3 class="mb-2 text-[12px] font-semibold uppercase tracking-[0.12em] text-lp-muted">
              {{ 'filters.status' | transloco }}
            </h3>
            <div class="flex flex-wrap gap-2">
              @for (s of statuses(); track s.id) {
                <lp-chip [selected]="f().statuses.includes(s.id)" (toggled)="nearby.toggleStatus(s.id)">{{
                  s.key | transloco
                }}</lp-chip>
              }
            </div>
          </section>
        }
        @if (hasPosition()) {
          <section>
            <h3 class="mb-2 text-[12px] font-semibold uppercase tracking-[0.12em] text-lp-muted">
              {{ 'filters.sortBy' | transloco }}
            </h3>
            <lp-segmented
              [label]="'filters.sortBy' | transloco"
              [options]="sortOptions()"
              [value]="f().sort"
              (valueChange)="nearby.patch({ sort: $event })"
            />
          </section>
        }
        @if (nearby.anyPhone()) {
          <lp-toggle
            [label]="'filters.withPhone' | transloco"
            [checked]="f().withPhone"
            (checkedChange)="nearby.patch({ withPhone: $event })"
          />
          <p class="-mt-4 text-[12px] text-lp-muted">{{ 'filters.withPhoneHint' | transloco }}</p>
        }
        <div class="flex flex-col gap-2">
          <lp-button variant="primary" (pressed)="open.set(false)">{{ showLabel() }}</lp-button>
          <lp-button variant="outline" (pressed)="nearby.reset()">{{ 'filters.resetAll' | transloco }}</lp-button>
        </div>
      </div>
    </lp-sheet>
  `,
})
export class FiltersSheet {
  readonly open = model(false);
  protected readonly nearby = inject(NearbyService);
  protected readonly f = this.nearby.filters;
  private readonly all: { id: StatusFilter; key: string }[] = [
    { id: 'garde', key: 'map.chipDuty' },
    { id: 'ouverte', key: 'map.chipOpen' },
    { id: 'h24', key: 'map.chip24' },
  ];
  protected readonly statuses = computed(() => this.all.filter((s) => this.nearby.availableStatuses().has(s.id)));
  protected readonly hasPosition = computed(() => !!this.loc.distanceOrigin());
  private readonly loc = inject(LocationService);
  private readonly tr = inject(TranslocoService);
  private readonly settings = inject(SettingsService);
  protected readonly sortOptions = computed(() => {
    this.settings.all();
    return [
      { value: 'distance' as const, label: this.tr.translate('filters.byDistance') },
      { value: 'name' as const, label: this.tr.translate('filters.byName') },
    ];
  });

  /** Compte exact avec les filtres courants : le bouton « Afficher N » ne ment jamais. */
  protected readonly showLabel = computed(() => {
    this.settings.all();
    const n = this.nearby.result().total;
    return this.tr.translate(n === 0 ? 'filters.show0' : n === 1 ? 'filters.show1' : 'filters.show', { count: n });
  });
}
