import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { DataService } from '../../core/data/data.service';
import { FavoritesService } from '../../core/data/favorites.service';
import { LocationService } from '../../core/location/location.service';
import { PushService } from '../../core/notify/push.service';
import { LogService } from '../../core/system/log.service';
import { LpLogo } from '../../shared/ui/lp-logo';
import { SettingsService } from '../../core/system/settings.service';

const MAX_MS = 1500;

/** Initialise base, migrations, thème et langue ; sort dès que prêt, au plus 1,5 s. Même couleur que le splash natif. */
@Component({
  selector: 'lp-splash-page',
  imports: [TranslocoPipe, LpLogo],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="flex min-h-dvh flex-col items-center justify-center bg-[#3F5A36] px-6 text-center text-white">
      <h1 class="m-0"><lp-logo variant="horizontal" [size]="48" [onDark]="true" /></h1>
      <p class="mt-3 flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.12em] text-[#CAF0B8]">
        <span class="h-1.5 w-1.5 rounded-full bg-brand-lime" aria-hidden="true"></span>{{ 'app.tagline' | transloco
        }}<span class="h-1.5 w-1.5 rounded-full bg-brand-lime" aria-hidden="true"></span>
      </p>
    </main>
  `,
})
export class SplashPage {
  private readonly data = inject(DataService);
  private readonly settings = inject(SettingsService);
  private readonly router = inject(Router);
  private readonly loc = inject(LocationService);
  private readonly favorites = inject(FavoritesService);
  private readonly log = inject(LogService);
  private readonly push = inject(PushService);

  constructor() {
    void this.start();
  }

  private async start(): Promise<void> {
    const boot = this.data
      .init()
      .then(() => this.favorites.load())
      .then(() => void this.loc.init())
      .catch((e: unknown) => this.log.error(`démarrage : ${e instanceof Error ? e.message : 'inconnu'}`));
    await Promise.race([boot, new Promise((r) => setTimeout(r, MAX_MS))]);
    const next = this.settings.all().onboardingDone ? '/tabs/map' : '/onboarding';
    await this.router.navigateByUrl(next, { replaceUrl: true });
    void boot.then(() => this.data.refresh());
    // Laisser la carte s'afficher avant de proposer quoi que ce soit.
    if (next === '/tabs/map') setTimeout(() => void this.push.offer(), 4000);
  }
}
