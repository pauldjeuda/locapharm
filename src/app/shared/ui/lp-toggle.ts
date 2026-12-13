import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';

@Component({
  selector: 'lp-toggle',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <button
      type="button"
      role="switch"
      [attr.aria-checked]="checked()"
      [attr.aria-label]="label()"
      class="flex min-h-[48px] w-full items-center justify-between gap-4 text-left"
      (click)="checked.set(!checked())"
    >
      <span class="text-[14px] font-semibold leading-5 lp-wrap">{{ label() }}</span>
      <span
        class="relative block h-8 w-14 shrink-0 rounded-full transition-colors duration-[220ms]"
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
