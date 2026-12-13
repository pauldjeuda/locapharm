import { Injectable, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { TranslocoService } from '@jsverse/transloco';
import { APP_CONFIG } from '../config/app-config';
import { CITY_NAMES } from '../geo/geo';
import { toPharmacyView } from '../data/to-pharmacy-view';
import type { Pharmacy } from '../models/types';
import { PlatformService } from './platform.service';
import { ToastService } from './toast.service';

/** Appeler, « Y aller », copier : un seul endroit, utilisé par la carte, les gardes, les favoris et la fiche. */
@Injectable({ providedIn: 'root' })
export class ActionsService {
  private readonly platform = inject(PlatformService);
  private readonly toast = inject(ToastService);
  private readonly t = inject(TranslocoService);
  private readonly router = inject(Router);
  private readonly cfg = inject(APP_CONFIG);

  readonly phoneChoice = signal<Pharmacy | null>(null);
  readonly directionsChoice = signal<Pharmacy | null>(null);

  call(p: Pharmacy): void {
    void this.platform.impact();
    if (p.phones.length === 0) return;
    if (p.phones.length === 1) this.platform.call(p.phones[0] as string);
    else this.phoneChoice.set(p);
  }

  dial(phone: string): void {
    this.phoneChoice.set(null);
    this.platform.call(phone);
  }

  async copy(phone: string): Promise<void> {
    await this.platform.copy(phone);
    void this.platform.impact(false);
    this.toast.show(this.t.translate('common.copied'));
  }

  copyFirst(p: Pharmacy): void {
    const phone = p.phones[0];
    if (phone) void this.copy(phone);
  }

  directions(p: Pharmacy): void {
    void this.platform.impact();
    // Interface dédiée : tracé réel depuis la position, guidage en direct (l'application externe n'est qu'un repli).
    if (this.cfg.flags.route) {
      void this.router.navigate(['/route', p.lpId]);
      return;
    }
    if (this.platform.platform === 'ios') this.directionsChoice.set(p);
    else void this.platform.openDirections(p);
  }

  openWith(p: Pharmacy, app: 'apple' | 'google'): void {
    this.directionsChoice.set(null);
    void this.platform.openDirections(p, app);
  }

  async share(p: Pharmacy): Promise<void> {
    const view = toPharmacyView(p, { status: null, distanceM: null });
    const phone = view.phones[0];
    const text = this.t.translate(phone ? 'pharmacy.shareText' : 'pharmacy.shareTextNoPhone', {
      name: p.name,
      address: view.addressLine || CITY_NAMES[p.city],
      phone: phone ?? '',
    });
    await this.platform.share(p, text);
  }
}
