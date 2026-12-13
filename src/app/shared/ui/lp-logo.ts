import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { ThemeService } from '../../core/system/theme.service';

export type LogoVariant = 'horizontal' | 'mark';

/** Logo officiel (brand/). Les fichiers sont utilisés tels quels ; seul le choix clair/sombre change, en fondu. */
@Component({
  selector: 'lp-logo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'relative inline-block shrink-0', '[style.height.px]': 'height()', '[style.width.px]': 'width()' },
  template: `
    <img
      class="absolute inset-0 h-full w-full transition-opacity duration-500"
      [class.opacity-0]="dark()"
      [src]="lightSrc()"
      [alt]="alt"
      [attr.aria-hidden]="dark() ? 'true' : null"
    />
    <img
      class="absolute inset-0 h-full w-full opacity-0 transition-opacity duration-500"
      [class.opacity-100]="dark()"
      [src]="darkSrc()"
      [alt]="alt"
      [attr.aria-hidden]="dark() ? null : 'true'"
    />
  `,
})
export class LpLogo {
  readonly variant = input<LogoVariant>('horizontal');
  /** Hauteur en px (minimum 28 pour la version avec le nom, 24 pour le symbole). */
  readonly size = input(32);
  /** Fond sombre sous le logo ; `null` = suit le thème de l'application. */
  readonly onDark = input<boolean | null>(null);
  protected readonly alt = 'Locapharm';
  private readonly theme = inject(ThemeService);

  protected readonly dark = computed(() => this.onDark() ?? this.theme.dark());
  protected readonly height = computed(() => Math.max(this.size(), this.variant() === 'mark' ? 24 : 28));
  protected readonly width = computed(() =>
    this.variant() === 'mark' ? this.height() : Math.round((this.height() * 792) / 120),
  );
  protected readonly lightSrc = computed(() =>
    this.variant() === 'mark' ? 'assets/brand/mark-on-light.svg' : 'assets/brand/logo-horizontal-light.svg',
  );
  protected readonly darkSrc = computed(() =>
    this.variant() === 'mark' ? 'assets/brand/mark-on-dark.svg' : 'assets/brand/logo-horizontal-dark.svg',
  );
}
