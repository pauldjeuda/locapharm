import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { toPharmacyView } from '../../core/data/to-pharmacy-view';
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
          @if (vm().badge; as b) {
            <lp-status-badge [status]="b" />
          }
        </span>
        @let st = item().status | lpStatusShort;
        @if (vm().distanceM !== null || st) {
          <span class="tabular mt-1 block text-[18px] font-semibold leading-[22px]">
            @if (vm().distanceM !== null) {
              <span [attr.aria-label]="'a11y.distance' | transloco: { distance: (vm().distanceM! | lpDistance) }">{{
                vm().distanceM! | lpDistance
              }}</span>
            }
            @if (st) {
              <span class="text-[14px] font-medium text-lp-muted"
                >{{ vm().distanceM !== null ? '· ' : '' }}{{ st }}</span
              >
            }
          </span>
        }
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
        @if (vm().canCall) {
          <lp-icon-button
            icon="call"
            [tone]="item().status.kind === 'garde' ? 'sage' : 'tonal'"
            [label]="'a11y.callPharmacy' | transloco: { name: item().p.name }"
            lpLongPress
            (lpLongPress)="copyPhone.emit()"
            (pressed)="call.emit()"
          />
        }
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

  protected readonly vm = computed(() =>
    toPharmacyView(this.item().p, { status: this.item().status, distanceM: this.item().distanceM }),
  );
  protected place(): string {
    return this.vm().addressLine;
  }
}
