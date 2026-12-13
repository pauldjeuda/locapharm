import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import type { ListItem } from '../../core/proximity/select';
import { LpLongPress } from '../directives/long-press';
import { LpDistancePipe, LpStatusShortPipe } from '../pipes/format.pipes';
import { LpIconButton } from './lp-icon-button';
import { LpStatusBadge } from './lp-status-badge';

/** Ligne de la liste « Les plus proches » : nom sur 2 lignes (jamais d'ellipse), boutons dessous si la largeur manque. */
@Component({
  selector: 'lp-pharmacy-row',
  imports: [LpStatusBadge, LpIconButton, LpDistancePipe, LpStatusShortPipe, TranslocoPipe, LpLongPress],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <article
      class="flex flex-wrap items-center gap-x-3 gap-y-2 border-l-4 px-4 py-3"
      [class]="selected() ? 'border-brand-lime bg-lp-chip/60' : 'border-transparent'"
      [class.opacity-80]="item().status.kind === 'fermee'"
    >
      <button
        type="button"
        class="min-h-[48px] min-w-0 flex-1 basis-[11rem] text-left"
        [attr.aria-label]="'a11y.openPharmacy' | transloco: { name: item().p.name }"
        (click)="activate.emit()"
      >
        <span class="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span class="font-syne text-[16px] font-bold leading-[22px] lp-wrap">{{ item().p.name }}</span>
          <lp-status-badge [status]="item().status" />
        </span>
        <span
          class="tabular mt-1 block text-[18px] font-semibold leading-[22px]"
          [attr.aria-label]="'a11y.distance' | transloco: { distance: (item().distanceM | lpDistance) }"
        >
          {{ item().distanceM | lpDistance }}
          @if (item().status | lpStatusShort; as s) {
            <span class="text-[14px] font-medium text-lp-muted">· {{ s }}</span>
          }
        </span>
        @if (place()) {
          <span class="mt-0.5 block text-[12px] leading-4 text-lp-muted lp-wrap">
            {{ place() }}
            @if (item().otherBank) {
              · {{ 'map.otherBank' | transloco }}
            }
          </span>
        }
      </button>
      <div class="flex flex-none gap-2">
        <lp-icon-button
          icon="call"
          [tone]="item().status.kind === 'garde' ? 'sage' : 'tonal'"
          [label]="
            (item().p.phones.length ? 'a11y.callPharmacy' : 'pharmacy.noPhone') | transloco: { name: item().p.name }
          "
          [disabled]="false"
          lpLongPress
          (lpLongPress)="copyPhone.emit()"
          (pressed)="call.emit()"
        />
        <lp-icon-button
          icon="navigate"
          tone="ink"
          [label]="'a11y.directionsTo' | transloco: { name: item().p.name }"
          (pressed)="directions.emit()"
        />
      </div>
    </article>
  `,
})
export class LpPharmacyRow {
  readonly item = input.required<ListItem>();
  readonly selected = input(false);
  readonly activate = output<void>();
  readonly call = output<void>();
  readonly copyPhone = output<void>();
  readonly directions = output<void>();

  protected place(): string {
    const p = this.item().p;
    return [p.quartier, p.landmark].filter(Boolean).join(', ');
  }
}
