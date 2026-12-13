import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { ActionsService } from '../../core/system/actions.service';
import { LpButton } from './lp-button';
import { LpSheet } from './lp-sheet';

/** Feuilles globales : choix du numéro à appeler, choix de l'application de cartes (iOS). */
@Component({
  selector: 'lp-action-sheets',
  imports: [LpSheet, LpButton, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <lp-sheet
      [open]="!!actions.phoneChoice()"
      [label]="'pharmacy.choosePhone' | transloco"
      (openChange)="!$event && actions.phoneChoice.set(null)"
    >
      <div class="flex flex-col gap-3 pb-2">
        @for (ph of phones(); track ph) {
          <lp-button variant="primary" (pressed)="actions.dial(ph)"
            ><span class="tabular">{{ ph }}</span></lp-button
          >
        }
        <p class="text-center text-[12px] text-lp-muted">{{ 'pharmacy.copyHint' | transloco }}</p>
      </div>
    </lp-sheet>
    <lp-sheet
      [open]="!!actions.directionsChoice()"
      [label]="'pharmacy.directionsChoose' | transloco"
      (openChange)="!$event && actions.directionsChoice.set(null)"
    >
      <div class="flex flex-col gap-3 pb-2">
        <lp-button variant="primary" (pressed)="open('apple')">{{ 'pharmacy.appleMaps' | transloco }}</lp-button>
        <lp-button variant="outline" (pressed)="open('google')">{{ 'pharmacy.googleMaps' | transloco }}</lp-button>
      </div>
    </lp-sheet>
  `,
})
export class LpActionSheets {
  protected readonly actions = inject(ActionsService);
  protected readonly phones = computed(() => this.actions.phoneChoice()?.phones ?? []);

  protected open(app: 'apple' | 'google'): void {
    const p = this.actions.directionsChoice();
    if (p) this.actions.openWith(p, app);
  }
}
