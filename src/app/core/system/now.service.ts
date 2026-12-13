import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { systemClock, type Clock } from '../time/clock';
import { PlatformService } from './platform.service';

/** Horloge réactive : se met à jour chaque minute et au retour au premier plan, pour recalculer les statuts. */
@Injectable({ providedIn: 'root' })
export class NowService implements Clock {
  private readonly _now = signal(systemClock.now());
  readonly now$ = this._now.asReadonly();

  constructor() {
    const timer = setInterval(() => this.tick(), 30_000);
    const off = inject(PlatformService).onResume(() => this.tick());
    inject(DestroyRef).onDestroy(() => {
      clearInterval(timer);
      off();
    });
  }

  now(): number {
    return systemClock.now();
  }

  tick(): void {
    this._now.set(systemClock.now());
  }
}
