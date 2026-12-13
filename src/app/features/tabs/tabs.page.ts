import { ChangeDetectionStrategy, Component } from '@angular/core';
import { IonTabBar, IonTabButton, IonTabs } from '@ionic/angular';
import { TranslocoPipe } from '@jsverse/transloco';
import { LpIcon } from '../../shared/ui/lp-icon';

/** Barre d'onglets flottante : pilule noire, onglet actif en pilule blanche (maquette). */
@Component({
  selector: 'lp-tabs-page',
  imports: [IonTabs, IonTabBar, IonTabButton, LpIcon, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'ion-page' },
  template: `
    <ion-tabs>
      <ion-tab-bar slot="bottom" class="lp-tabbar">
        @for (t of tabs; track t.id) {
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
  protected readonly tabs = [
    { id: 'map', icon: 'map', key: 'tabs.map' },
    { id: 'duty', icon: 'medkit', key: 'tabs.duty' },
    { id: 'favorites', icon: 'heart', key: 'tabs.favorites' },
    { id: 'settings', icon: 'settings', key: 'tabs.settings' },
  ] as const;
}
