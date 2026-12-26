import { ChangeDetectionStrategy, Component, DestroyRef, effect, inject } from '@angular/core';
import { App as CapApp } from '@capacitor/app';
import { IonApp, IonRouterOutlet } from '@ionic/angular';
import { TranslocoService } from '@jsverse/transloco';
import { Router } from '@angular/router';
import { PushService } from './core/notify/push.service';
import { LayerService } from './core/system/layer.service';
import { PlatformService } from './core/system/platform.service';
import { isHapticTarget } from './core/system/haptics';
import { SettingsService } from './core/system/settings.service';
import { ThemeService } from './core/system/theme.service';
import { EmergencySheet } from './features/emergency/emergency-sheet';
import { LpActionSheets } from './shared/ui/lp-action-sheets';
import { LpDialog } from './shared/ui/lp-dialog';
import { LpToast } from './shared/ui/lp-toast';

@Component({
  selector: 'lp-root',
  imports: [IonApp, IonRouterOutlet, LpToast, LpDialog, LpActionSheets, EmergencySheet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ion-app>
      <ion-router-outlet />
      <lp-action-sheets />
      <lp-emergency-sheet />
      <lp-toast />
      <lp-dialog />
    </ion-app>
  `,
})
export class App {
  private readonly settings = inject(SettingsService);
  private readonly t = inject(TranslocoService);
  private readonly layers = inject(LayerService);
  private readonly router = inject(Router);
  private readonly platform = inject(PlatformService);
  private readonly theme = inject(ThemeService);

  private readonly push = inject(PushService);

  constructor() {
    void this.push.start();
    effect(() => {
      const s = this.settings.all();
      this.t.setActiveLang(s.lang);
      document.documentElement.lang = s.lang;
      this.platform.hapticsEnabled = s.haptics;
      const dark = s.theme === 'dark' || (s.theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
      document.documentElement.classList.toggle('dark', dark);
      this.theme.dark.set(dark);
    });
    const mq = matchMedia('(prefers-color-scheme: dark)');
    const onScheme = (): void => {
      if (this.settings.all().theme !== 'auto') return;
      document.documentElement.classList.toggle('dark', mq.matches);
      this.theme.dark.set(mq.matches);
    };
    mq.addEventListener('change', onScheme);
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') this.layers.closeTop();
    };
    document.addEventListener('keydown', onKey);
    const onTap = (e: Event): void => {
      if (isHapticTarget(e.target)) void this.platform.impact();
    };
    document.addEventListener('click', onTap, true);
    let removeBack: (() => void) | undefined;
    void CapApp.addListener('backButton', ({ canGoBack }) => {
      if (this.layers.closeTop()) return;
      if (canGoBack) history.back();
      else if (
        this.router.url.startsWith('/tabs/map') ||
        this.router.url === '/' ||
        this.router.url.startsWith('/splash')
      )
        void CapApp.exitApp();
      else void this.router.navigateByUrl('/tabs/map');
    }).then((h) => (removeBack = () => void h.remove()));
    inject(DestroyRef).onDestroy(() => {
      document.removeEventListener('click', onTap, true);
      mq.removeEventListener('change', onScheme);
      document.removeEventListener('keydown', onKey);
      removeBack?.();
    });
  }
}
