import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
}

@Component({
  selector: 'lp-segmented',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div role="radiogroup" [attr.aria-label]="label()" class="flex gap-1 rounded-full bg-lp-chip p-1">
      @for (o of options(); track o.value) {
        <button
          type="button"
          role="radio"
          [attr.aria-checked]="o.value === value()"
          class="min-h-[44px] flex-1 rounded-full px-3 text-[14px] font-semibold transition-colors duration-[120ms]"
          [class]="o.value === value() ? 'bg-lp-ink text-lp-onink' : 'text-lp-muted'"
          (click)="value.set(o.value)"
        >
          {{ o.label }}
        </button>
      }
    </div>
  `,
})
export class LpSegmented<T extends string = string> {
  readonly options = input.required<SegmentOption<T>[]>();
  readonly label = input.required<string>();
  readonly value = model.required<T>();
}
