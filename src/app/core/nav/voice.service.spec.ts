import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PlatformService } from '../system/platform.service';
import { SettingsService } from '../system/settings.service';
import { VoiceService } from './voice.service';

function make(platform: 'ios' | 'android') {
  localStorage.clear();
  TestBed.configureTestingModule({ providers: [{ provide: PlatformService, useValue: { platform, isNative: true } }] });
  TestBed.inject(SettingsService).set('lang', 'fr');
  const v = TestBed.inject(VoiceService);
  const ios = {
    prepare: vi.fn(async () => undefined),
    speak: vi.fn(async () => undefined),
    stop: vi.fn(async () => undefined),
  };
  const android = {
    speak: vi.fn<(o: { text: string }) => Promise<void>>(async () => undefined),
    stop: vi.fn(async () => undefined),
    isLanguageSupported: vi.fn(async () => ({ supported: true })),
  };
  v.api = { ios, android } as never;
  return { v, ios, android };
}

describe('VoiceService', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('iPhone : voix de guidage dédiée, en français, préparée avant le départ', async () => {
    const { v, ios, android } = make('ios');
    v.prepare();
    v.speak('Bonjour');
    await vi.runAllTimersAsync();
    expect(ios.prepare).toHaveBeenCalledWith({ lang: 'fr-FR' });
    expect(ios.speak).toHaveBeenCalledWith({ text: 'Bonjour', lang: 'fr-FR' });
    expect(android.speak).not.toHaveBeenCalled();
  });
  it('Android : moteur pas encore prêt au départ, la première consigne est dite dès qu’il l’est', async () => {
    const { v, android } = make('android');
    android.speak.mockRejectedValueOnce(new Error('Not yet initialized')).mockRejectedValueOnce(new Error('idem'));
    v.speak('Départ');
    await vi.runAllTimersAsync();
    expect(android.speak).toHaveBeenCalledTimes(3);
    expect(v.failed()).toBe(false);
  });
  it('Android : une consigne périmée n’est pas dite en retard', async () => {
    const { v, android } = make('android');
    android.speak.mockRejectedValueOnce(new Error('Not yet initialized'));
    v.speak('Ancienne');
    v.speak('Nouvelle');
    await vi.runAllTimersAsync();
    expect(android.speak.mock.calls.map((c) => c[0].text)).toEqual(['Ancienne', 'Nouvelle']);
  });
  it('aucune voix : signalé, après plusieurs essais', async () => {
    const { v, android } = make('android');
    android.speak.mockRejectedValue(new Error('absente'));
    v.speak('Départ');
    await vi.runAllTimersAsync();
    expect(v.failed()).toBe(true);
  });
  it('voix coupée : silence', async () => {
    const { v, ios } = make('ios');
    v.toggle();
    v.speak('Départ');
    v.prepare();
    await vi.runAllTimersAsync();
    expect(ios.speak).not.toHaveBeenCalled();
    expect(ios.prepare).not.toHaveBeenCalled();
  });
});
