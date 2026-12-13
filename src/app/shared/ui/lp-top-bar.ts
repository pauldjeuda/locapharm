import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { LpIconButton } from './lp-icon-button';

@Component({
  selector: 'lp-top-bar',
  imports: [LpIconButton, TranslocoPipe],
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
        } @else {
          <img class="h-8 w-8 dark:hidden" src="icons/logo.svg" alt="" width="32" height="32" />
          <img class="hidden h-8 w-8 dark:block" src="icons/logo-dark.svg" alt="" width="32" height="32" />
        }
        <span class="font-syne text-[20px] font-bold leading-[26px] tracking-tight lp-wrap">{{
          title() || ('app.name' | transloco)
        }}</span>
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
  readonly backPressed = output<void>();
  readonly emergencyPressed = output<void>();
}
