import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { LpIcon } from './lp-icon';

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'danger';

@Component({
  selector: 'lp-button',
  imports: [LpIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class.block]': 'block()',
    '[class.w-full]': 'block()',
    '[style.display]': 'block() ? "block" : "inline-block"',
  },
  template: `
    <button
      type="button"
      [class]="classes()"
      [disabled]="disabled() || loading()"
      [attr.aria-busy]="loading() || null"
      (click)="pressed.emit()"
    >
      @if (loading()) {
        <span
          class="h-5 w-5 animate-spin rounded-full border-2 border-current border-t-transparent"
          aria-hidden="true"
        ></span>
      } @else {
        <ng-content />
        @if (arrow()) {
          <lp-icon name="arrow-forward" [size]="18" class="-rotate-45" />
        }
      }
    </button>
  `,
})
export class LpButton {
  readonly variant = input<ButtonVariant>('primary');
  readonly loading = input(false);
  readonly disabled = input(false);
  readonly block = input(true);
  readonly arrow = input(false);
  readonly pressed = output<void>();

  protected readonly classes = computed(() => {
    const base =
      'flex min-h-[56px] w-full items-center justify-center gap-2 rounded-full px-6 font-semibold text-[14px] tracking-wide transition-transform duration-[120ms] active:scale-[0.97] disabled:opacity-50 disabled:active:scale-100';
    const v: Record<ButtonVariant, string> = {
      primary: 'bg-lp-ink text-lp-onink',
      secondary: 'bg-brand-sage text-white',
      outline: 'border-2 border-lp-ink bg-transparent text-lp-fg',
      danger: 'bg-lp-danger text-white dark:text-[#3A0A06]',
    };
    return `${base} ${v[this.variant()]}`;
  });
}
