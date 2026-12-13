import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { ThemeService } from '../../core/system/theme.service';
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
          <span class="relative h-8 w-8 shrink-0">
            <img
              class="absolute inset-0 h-8 w-8 transition-opacity duration-500"
              [class.opacity-0]="dark()"
              src="icons/logo.svg"
              alt=""
              width="32"
              height="32"
            />
            <img
              class="absolute inset-0 h-8 w-8 opacity-0 transition-opacity duration-500"
              [class.opacity-100]="dark()"
              src="icons/logo-dark.svg"
              alt=""
              width="32"
              height="32"
            />
          </span>
        }
        <span
          class="font-syne text-[20px] font-bold leading-[26px] tracking-tight transition-colors duration-500 lp-wrap"
          [style.color]="onDark() === null ? null : onDark() ? '#fff' : 'rgb(var(--lp-fg))'"
          >{{ title() || ('app.name' | transloco) }}</span
        >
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
  protected readonly dark = computed(() => this.onDark() ?? this.theme.dark());
  private readonly theme = inject(ThemeService);
  readonly backPressed = output<void>();
  readonly emergencyPressed = output<void>();
}
