import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

/** Puce de filtre : 36 px visibles, zone tactile de 44 px. */
@Component({
  selector: 'lp-chip',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: 'display:inline-block;flex:none' },
  template: `
    <button
      type="button"
      class="flex min-h-[44px] items-center"
      [attr.aria-pressed]="selected()"
      (click)="toggled.emit()"
    >
      <span
        class="flex h-9 items-center gap-1.5 rounded-full px-4 text-[12px] font-semibold tracking-[0.04em] shadow-sm transition-transform duration-[120ms] active:scale-95"
        [class]="selected() ? 'bg-lp-ink text-lp-onink' : 'bg-lp-card text-lp-muted'"
      >
        @if (selected()) {
          <span class="h-1.5 w-1.5 rounded-full bg-brand-lime dark:bg-brand-ink" aria-hidden="true"></span>
        }
        <ng-content />
      </span>
    </button>
  `,
})
export class LpChip {
  readonly selected = input(false);
  readonly toggled = output<void>();
}
