import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { LpIconButton } from './lp-icon-button';
import { LpLogo } from './lp-logo';

@Component({
  selector: 'lp-top-bar',
  imports: [LpIconButton, LpLogo, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="flex min-h-16 items-center justify-between gap-2 px-5 pt-[var(--lp-safe-top)]">
      <div class="flex min-w-0 items-center gap-2">
        @if (back()) {
          <lp-icon-button
            icon="arrow-back"
            tone="tonal"
            [label]="'common.back' | transloco"
            (pressed)="backPressed.emit()"
          />
        } @else if (!title()) {
          <lp-logo variant="horizontal" [size]="32" [onDark]="onDark()" />
        } @else {
          <lp-logo variant="mark" [size]="32" [onDark]="onDark()" />
        }
        @if (back() || title()) {
          <span
            class="font-syne text-[20px] font-bold leading-[26px] tracking-tight transition-colors duration-500 lp-wrap"
            [style.color]="onDark() === null ? null : onDark() ? '#fff' : 'rgb(var(--lp-fg))'"
            >{{ title() }}</span
          >
        }
      </div>
      <ng-content />
      @if (emergency()) {
        <lp-icon-button
          icon="call"
          tone="sage"
          [label]="'a11y.openEmergency' | transloco"
          (pressed)="emergencyPressed.emit()"
        />
      }
    </header>
  `,
})
export class LpTopBar {
  readonly title = input('');
  readonly back = input(false);
  readonly emergency = input(true);
  /** Fond sombre sous la barre (carte en mode nuit) : texte blanc, fondu de 500 ms. `null` = suit le thème de l'app. */
  readonly onDark = input<boolean | null>(null);
  readonly backPressed = output<void>();
  readonly emergencyPressed = output<void>();
}
