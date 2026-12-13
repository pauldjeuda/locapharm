import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';

@Component({
  selector: 'lp-toggle',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: 'display:inline-block' },
  template: `
    <button
      type="button"
      role="switch"
      [attr.aria-checked]="checked()"
      [attr.aria-label]="label()"
      class="flex min-h-[44px] min-w-[56px] items-center"
      (click)="checked.set(!checked())"
    >
      <span
        class="relative block h-8 w-14 rounded-full transition-colors duration-[220ms]"
        [class]="checked() ? 'bg-lp-ink' : 'bg-lp-chip'"
      >
        <span
          class="absolute left-1 top-1 h-6 w-6 rounded-full transition-transform duration-[220ms]"
          [class]="checked() ? 'translate-x-6 bg-brand-lime dark:bg-brand-ink' : 'translate-x-0 bg-lp-card shadow'"
        ></span>
      </span>
    </button>
  `,
})
export class LpToggle {
  readonly label = input.required<string>();
  readonly checked = model(false);
}
