import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { LocationService } from '../location/location.service';
import { fx } from '../testing/fixtures';
import { provideI18n } from '../i18n/transloco';
import { NavigationService } from './navigation.service';

describe('NavigationService : aperçu quitté avant la fin de la demande de position', () => {
  it('le GPS n’est pas démarré dans le dos de l’utilisateur', async () => {
    localStorage.clear();
    let answer: () => void = () => undefined;
    const loc = {
      position: signal(null),
      imprecision: signal(null),
      fresh: () => false,
      locate: vi.fn(async () => undefined),
      askPrecise: () => new Promise<void>((r) => (answer = r)),
      startTracking: vi.fn(async () => undefined),
      stopTracking: vi.fn(),
      setFine: vi.fn(async () => undefined),
      setGuidance: vi.fn(async () => undefined),
    };
    TestBed.configureTestingModule({
      providers: [provideI18n('fr'), { provide: LocationService, useValue: loc }],
    });
    const nav = TestBed.inject(NavigationService);
    const opening = nav.open(fx('A'));
    nav.leave();
    answer();
    await opening;
    expect(loc.startTracking).not.toHaveBeenCalled();
    expect(loc.setFine).not.toHaveBeenCalledWith(true);
    expect(nav.phase()).toBe('idle');
  });
});
