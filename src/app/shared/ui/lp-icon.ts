import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Icône du sprite SVG local (aucune police d'icônes). Décorative : le libellé est porté par le bouton. */
@Component({
  selector: 'lp-icon',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[style.width.px]': 'size()', '[style.height.px]': 'size()', style: 'display:inline-flex;flex:none' },
  template: `<svg [attr.width]="size()" [attr.height]="size()" aria-hidden="true" focusable="false" fill="currentColor">
    <use [attr.href]="'icons/sprite.svg#i-' + name()" />
  </svg>`,
})
export class LpIcon {
  readonly name = input.required<string>();
  readonly size = input(24);
}
