import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { IonTabBar, IonTabButton, IonTabs } from '@ionic/angular';
import { TranslocoPipe } from '@jsverse/transloco';
import { DataService } from '../../core/data/data.service';
import { LayerService } from '../../core/system/layer.service';
import { LpIcon } from '../../shared/ui/lp-icon';

const ALL = [
  { id: 'map', icon: 'map', key: 'tabs.map' },
  { id: 'duty', icon: 'medkit', key: 'tabs.duty' },
  { id: 'favorites', icon: 'heart', key: 'tabs.favorites' },
  { id: 'settings', icon: 'settings', key: 'tabs.settings' },
] as const;

/** Barre d'onglets flottante : pilule noire, onglet actif en pilule blanche (maquette). */
@Component({
  selector: 'lp-tabs-page',
  imports: [IonTabs, IonTabBar, IonTabButton, LpIcon, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'ion-page' },
  template: `
    <ion-tabs>
      <ion-tab-bar slot="bottom" class="lp-tabbar" [class.lp-tabbar-hidden]="layers.openCount() > 0">
        @for (t of tabs(); track t.id) {
          <ion-tab-button [tab]="t.id" [attr.aria-label]="t.key | transloco">
            <lp-icon [name]="t.icon" [size]="22" />
            <span>{{ t.key | transloco }}</span>
          </ion-tab-button>
        }
      </ion-tab-bar>
    </ion-tabs>
  `,
})
export class TabsPage {
  /** Une feuille ou un dialogue ouvert range la barre : plus rien de la modale n'est masqué. */
  protected readonly layers = inject(LayerService);

  private readonly data = inject(DataService);
  /** « Gardes » n'apparaît que si une garde autorisée est publiée : un onglet vide serait une promesse non tenue. */
  protected readonly tabs = computed(() => ALL.filter((t) => t.id !== 'duty' || this.data.dutyAvailable()));
}
