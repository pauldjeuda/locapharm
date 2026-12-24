import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PlatformService } from '../system/platform.service';
import { SettingsService } from '../system/settings.service';
import { VoiceService } from './voice.service';

const v = (voiceURI: string, lang: string, localService = true) => ({ voiceURI, lang, localService });
const VOICES = [
  v('en-gb-x-gba-local', 'en-GB'),
  v('fr-fr-x-frb-local', 'fr-FR'),
  v('fr-fr-x-frc-network', 'fr-FR', false),
  v('fr-fr-x-vlf-local', 'fr-FR'),
];

function make(platform: 'ios' | 'android') {
  localStorage.clear();
  TestBed.configureTestingModule({ providers: [{ provide: PlatformService, useValue: { platform, isNative: true } }] });
  TestBed.inject(SettingsService).set('lang', 'fr');
  const v = TestBed.inject(VoiceService);
  const ios = {
    prepare: vi.fn(async () => ({ name: 'Audrey', quality: 'enhanced' })),
    speak: vi.fn(async () => undefined),
    stop: vi.fn(async () => undefined),
  };
  const android = {
    speak: vi.fn<(o: { text: string; voice?: number }) => Promise<void>>(async () => undefined),
    stop: vi.fn(async () => undefined),
    getSupportedVoices: vi.fn(async () => ({ voices: VOICES })),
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
  it('iPhone : la voix choisie est connue, pour proposer mieux si elle est mécanique', async () => {
    const { v } = make('ios');
    v.prepare();
    await vi.runAllTimersAsync();
    expect(v.info()).toEqual({ name: 'Audrey', quality: 'enhanced' });
  });
  it('Android : voix de femme installée sur le téléphone, jamais une voix en ligne', async () => {
    const { v, android } = make('android');
    v.speak('Départ');
    await vi.runAllTimersAsync();
    expect(android.speak.mock.calls[0]?.[0].voice).toBe(3);
  });
  it('Android : voix choisie muette, retour à celle du téléphone', async () => {
    const { v, android } = make('android');
    android.speak.mockImplementation(async (o) => {
      if (o.voice !== undefined) throw new Error('voix absente');
    });
    v.speak('Départ');
    await vi.runAllTimersAsync();
    expect(v.failed()).toBe(false);
  });
  it('Android : une consigne périmée n’est pas dite en retard', async () => {
    const { v, android } = make('android');
    android.speak.mockRejectedValueOnce(new Error('Not yet initialized'));
    v.speak('Ancienne');
    v.speak('Nouvelle');
    await vi.runAllTimersAsync();
    expect(android.speak.mock.calls.map((c) => c[0].text)).not.toContain('Ancienne');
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
