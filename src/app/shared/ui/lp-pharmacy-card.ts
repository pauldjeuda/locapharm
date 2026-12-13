import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import type { Pharmacy, Status } from '../../core/models/types';
import { LpDistancePipe, LpStatusDetailPipe } from '../pipes/format.pipes';
import { LpIcon } from './lp-icon';
import { LpIconButton } from './lp-icon-button';
import { LpStatusBadge } from './lp-status-badge';

/** Carte de pharmacie (gardes, favoris) : 28 px de rayon, nom sur 2 lignes, actions en bas. */
@Component({
  selector: 'lp-pharmacy-card',
  imports: [LpStatusBadge, LpIconButton, LpIcon, LpDistancePipe, LpStatusDetailPipe, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <article
      class="rounded-[28px] bg-lp-card p-5 shadow-[0_4px_20px_rgba(18,22,26,0.04),0_1px_4px_rgba(18,22,26,0.02)]"
    >
      <div class="flex items-start justify-between gap-3">
        <div class="flex flex-wrap items-center gap-2">
          @if (status(); as s) {
            <lp-status-badge [status]="s" />
          }
          <ng-content select="[meta]" />
        </div>
        <ng-content select="[menu]" />
      </div>
      <button
        type="button"
        class="mt-3 block w-full text-left"
        [attr.aria-label]="'a11y.openPharmacy' | transloco: { name: pharmacy().name }"
        (click)="activate.emit()"
      >
        <h3 class="font-syne text-[20px] font-bold leading-[26px] lp-wrap">{{ pharmacy().name }}</h3>
        <p class="mt-1 text-[14px] leading-5 text-lp-muted lp-wrap">{{ place() }}</p>
      </button>
      <div class="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-lp-line pt-4">
        <div class="min-w-0">
          @if (distanceM() !== null) {
            <p class="tabular text-[18px] font-semibold leading-[22px]">{{ distanceM()! | lpDistance }}</p>
          }
          @if (status(); as s) {
            <p class="mt-0.5 flex items-center gap-1 text-[12px] font-medium text-brand-deep dark:text-lp-sage lp-wrap">
              <lp-icon name="time-outline" [size]="14" />{{ s | lpStatusDetail }}
            </p>
          }
        </div>
        <div class="flex flex-none gap-2">
          <lp-icon-button
            icon="call"
            [tone]="status()?.kind === 'garde' ? 'sage' : 'tonal'"
            [label]="'a11y.callPharmacy' | transloco: { name: pharmacy().name }"
            (pressed)="call.emit()"
          />
          <lp-icon-button
            icon="navigate"
            tone="ink"
            [label]="'a11y.directionsTo' | transloco: { name: pharmacy().name }"
            (pressed)="directions.emit()"
          />
        </div>
      </div>
    </article>
  `,
})
export class LpPharmacyCard {
  readonly pharmacy = input.required<Pharmacy>();
  readonly status = input<Status | null>(null);
  readonly distanceM = input<number | null>(null);
  readonly activate = output<void>();
  readonly call = output<void>();
  readonly directions = output<void>();

  protected place(): string {
    const p = this.pharmacy();
    return [p.quartier, p.landmark].filter(Boolean).join(', ') || p.city;
  }
}
