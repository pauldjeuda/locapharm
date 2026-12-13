import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { DataService } from '../../core/data/data.service';
import { FavoritesService } from '../../core/data/favorites.service';
import { LocationService } from '../../core/location/location.service';
import { LogService } from '../../core/system/log.service';
import { SettingsService } from '../../core/system/settings.service';

const MAX_MS = 1500;

/** Initialise base, migrations, thème et langue ; sort dès que prêt, au plus 1,5 s. Même couleur que le splash natif. */
@Component({
  selector: 'lp-splash-page',
  imports: [TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="flex min-h-dvh flex-col items-center justify-center bg-[#3F5A36] px-6 text-center text-white">
      <img src="icons/logo-dark.svg" alt="" width="88" height="88" class="mb-6 h-[88px] w-[88px]" />
      <h1 class="font-syne text-[32px] font-extrabold uppercase leading-9 tracking-[0.04em]">
        {{ 'app.name' | transloco }}
      </h1>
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
  }
}
