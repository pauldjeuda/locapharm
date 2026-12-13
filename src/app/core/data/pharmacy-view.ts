import { Injectable, inject } from '@angular/core';
import type { Pharmacy, Status } from '../models/types';
import { resolveStatus } from '../status/status';
import { NearbyService } from '../proximity/nearby.service';
import { NowService } from '../system/now.service';
import { DataService } from './data.service';

/** Calcule le statut d'une pharmacie à l'instant courant avec les données chargées (fiche, favoris). */
@Injectable({ providedIn: 'root' })
export class PharmacyView {
  private readonly data = inject(DataService);
  private readonly now = inject(NowService);
  private readonly nearby = inject(NearbyService);

  status(p: Pharmacy): Status | null {
    const d = this.data.data();
    return resolveStatus(p, this.now.now$(), d.coverages, d.duties, this.nearby.hours(), this.data.isHoliday());
  }
}
