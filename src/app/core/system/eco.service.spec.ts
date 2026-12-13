import { describe, expect, it } from 'vitest';
import { autoEco, ecoActive, type EcoSignals } from './eco.service';

const calm: EcoSignals = { reducedMotion: false, batteryLevel: 0.8, charging: false, saveData: false };

describe('mode économie', () => {
  it('« Activé » et « Désactivé » ignorent l’appareil', () => {
    expect(ecoActive('on', calm)).toBe(true);
    expect(ecoActive('off', { ...calm, batteryLevel: 0.05 })).toBe(false);
  });
  it('automatique : inactif quand tout va bien', () => expect(autoEco(calm)).toBe(false));
  it('automatique : batterie faible hors charge', () => {
    expect(autoEco({ ...calm, batteryLevel: 0.2 })).toBe(true);
    expect(autoEco({ ...calm, batteryLevel: 0.15, charging: true })).toBe(false);
  });
  it('automatique : niveau de batterie inconnu = pas d’économie', () =>
    expect(autoEco({ ...calm, batteryLevel: null })).toBe(false));
  it('automatique : animations réduites ou économiseur de données', () => {
    expect(autoEco({ ...calm, reducedMotion: true })).toBe(true);
    expect(autoEco({ ...calm, saveData: true })).toBe(true);
  });
});
