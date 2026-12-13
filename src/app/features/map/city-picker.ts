import { ChangeDetectionStrategy, Component, computed, inject, model, signal } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { DataService } from '../../core/data/data.service';
import { CITY_NAMES } from '../../core/geo/geo';
import { LocationService } from '../../core/location/location.service';
import { CITY_IDS, type CityId } from '../../core/models/types';
import { LpButton } from '../../shared/ui/lp-button';
import { LpChip } from '../../shared/ui/lp-chip';
import { LpSheet } from '../../shared/ui/lp-sheet';

/** Choix de la ville puis du quartier (centre des fiches connues) ; retour à la position réelle. */
@Component({
  selector: 'lp-city-picker',
  imports: [LpSheet, LpChip, LpButton, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <lp-sheet [open]="open()" (openChange)="open.set($event)" [label]="'map.city' | transloco">
      <div class="flex flex-col gap-4 pb-2">
        <div class="flex gap-2">
          @for (c of cities; track c) {
            <lp-chip [selected]="city() === c" (toggled)="pickCity(c)">{{ names[c] }}</lp-chip>
          }
        </div>
        @if (quartiers().length > 0) {
          <h3 class="text-[12px] font-semibold uppercase tracking-[0.12em] text-lp-muted">
            {{ 'search.neighborhoods' | transloco: { city: names[city()] } }}
          </h3>
          <div class="flex max-h-60 flex-wrap gap-2 overflow-y-auto">
            @for (q of quartiers(); track q) {
              <lp-chip [selected]="false" (toggled)="pickQuartier(q)">{{ q }}</lp-chip>
            }
          </div>
        }
        <lp-button variant="outline" (pressed)="mine()">{{ 'map.recenter' | transloco }}</lp-button>
      </div>
    </lp-sheet>
  `,
})
export class CityPicker {
  readonly open = model(false);
  private readonly loc = inject(LocationService);
  private readonly data = inject(DataService);
  protected readonly cities = CITY_IDS;
  protected readonly names = CITY_NAMES;
  protected readonly city = signal<CityId>(this.loc.city());
  protected readonly quartiers = computed(() =>
    [
      ...new Set(
        this.data
          .pharmacies()
          .filter((p) => p.city === this.city() && p.quartier)
          .map((p) => p.quartier as string),
      ),
    ].sort((a, b) => a.localeCompare(b)),
  );

  protected pickCity(c: CityId): void {
    this.city.set(c);
    this.loc.chooseCity(c);
  }
  protected pickQuartier(q: string): void {
    this.loc.chooseQuartier(this.city(), q);
    this.open.set(false);
  }
  protected mine(): void {
    this.loc.useMyPosition();
    this.open.set(false);
  }
}
