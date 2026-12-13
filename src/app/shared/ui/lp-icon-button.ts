import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { LpIcon } from './lp-icon';

export type IconButtonTone = 'round' | 'ink' | 'accent' | 'sage' | 'tonal';

/** Bouton rond d'icône : cible de 48 px (44 px au minimum pour les commandes de carte). */
@Component({
  selector: 'lp-icon-button',
  imports: [LpIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button
      type="button"
      [class]="classes()"
      [attr.aria-label]="label()"
      [attr.aria-pressed]="pressedState()"
      [disabled]="disabled()"
      (click)="pressed.emit()"
    >
      <lp-icon [name]="icon()" [size]="iconSize()" />
      @if (badge() > 0) {
        <span
          class="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-lp-ink px-1 text-[10px] font-bold text-lp-onink"
          aria-hidden="true"
          >{{ badge() }}</span
        >
      }
    </button>
  `,
  host: { style: 'display:inline-block;position:relative' },
})
export class LpIconButton {
  readonly icon = input.required<string>();
  readonly label = input.required<string>();
  readonly tone = input<IconButtonTone>('round');
  readonly size = input<44 | 48>(48);
  readonly iconSize = input(22);
  readonly badge = input(0);
  readonly disabled = input(false);
  readonly pressedState = input<boolean | null>(null);
  readonly pressed = output<void>();

  protected readonly classes = computed(() => {
    const sz = this.size() === 44 ? 'h-11 w-11' : 'h-12 w-12';
    const t: Record<IconButtonTone, string> = {
      round: 'bg-lp-card text-lp-fg shadow-[0_8px_24px_rgba(18,22,26,0.08),0_2px_6px_rgba(18,22,26,0.04)]',
      ink: 'bg-lp-ink text-lp-onink',
      accent: 'bg-brand-lime text-brand-ink',
      sage: 'bg-brand-deep text-white',
      tonal: 'bg-lp-chip text-lp-fg',
    };
    return `relative flex ${sz} items-center justify-center rounded-full transition-transform duration-[120ms] active:scale-90 disabled:opacity-40 ${t[this.tone()]}`;
  });
}
