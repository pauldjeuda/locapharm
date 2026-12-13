import { Injectable, computed, inject, signal } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import type { Pharmacy } from '../models/types';
import { NowService } from '../system/now.service';
import { PlatformService } from '../system/platform.service';
import { ToastService } from '../system/toast.service';
import { DataService } from './data.service';
import type { Favorite } from './repo';

/** Favoris : copie (snapshot) de la fiche, lisible même si la fiche disparaît des données. */
@Injectable({ providedIn: 'root' })
export class FavoritesService {
  private readonly data = inject(DataService);
  private readonly now = inject(NowService);
  private readonly toast = inject(ToastService);
  private readonly t = inject(TranslocoService);
  private readonly platform = inject(PlatformService);

  readonly list = signal<Favorite[]>([]);
  readonly ids = computed(() => new Set(this.list().map((f) => f.lpId)));

  async load(): Promise<void> {
    this.list.set(await this.data.repository().listFavorites());
  }

  isFavorite(lpId: string): boolean {
    return this.ids().has(lpId);
  }

  async toggle(p: Pharmacy): Promise<void> {
    void this.platform.impact();
    if (this.isFavorite(p.lpId)) await this.remove(p, false);
    else {
      await this.data.repository().addFavorite(p, this.now.now());
      await this.load();
      this.toast.show(this.t.translate('pharmacy.favoriteAdded'));
    }
  }

  /** Retrait annulable pendant 5 s. */
  async remove(p: Pharmacy, withUndo = true): Promise<void> {
    const prev = this.list().find((f) => f.lpId === p.lpId);
    await this.data.repository().removeFavorite(p.lpId);
    await this.load();
    this.toast.show(this.t.translate(withUndo ? 'favorites.removed' : 'pharmacy.favoriteRemoved'), {
      actionLabel: this.t.translate('common.undo'),
      action: () => {
        void this.data
          .repository()
          .addFavorite(prev?.snapshot ?? p, prev?.addedMs ?? this.now.now())
          .then(() => this.load());
      },
    });
  }
}
