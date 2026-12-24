import { describe, expect, it } from 'vitest';
import { fromLocked, toPosition, watchOptions } from './capacitor-location';

describe('watchOptions', () => {
  it("fixe l'intervalle Android : sans lui, le plugin n'envoie qu'une position toutes les 15 s", () => {
    expect(watchOptions(1000)).toMatchObject({ interval: 1000, minimumUpdateInterval: 500 });
  });
});

describe('toPosition', () => {
  const pos = (c: object) =>
    toPosition({ timestamp: 1, coords: { latitude: 4, longitude: 9, accuracy: 5, ...c } } as never);
  it('direction du déplacement, jamais la boussole du téléphone', () =>
    expect(pos({ heading: 200, course: 90, speed: 3 }).headingDeg).toBe(90));
  it('déplacement inconnu sur iPhone : la boussole ne le remplace pas', () =>
    expect(pos({ heading: 200, course: null }).headingDeg).toBeNull());
  it('navigateur : cap standard', () => expect(pos({ heading: 45 }).headingDeg).toBe(45));
  it('vitesse et cap négatifs (iOS : inconnus) : jamais affichés', () =>
    expect(pos({ course: -1, speed: -1 })).toMatchObject({ headingDeg: null, speedMps: null }));
  it('précision absente (0) : jamais prise pour parfaite', () => expect(pos({ accuracy: 0 }).accuracyM).toBe(50));
});

describe('fromLocked (écran verrouillé)', () => {
  it('mêmes unités et mêmes champs que le suivi normal', () =>
    expect(
      fromLocked({
        latitude: 4,
        longitude: 9,
        accuracy: 7,
        altitude: null,
        altitudeAccuracy: null,
        simulated: false,
        bearing: 90,
        speed: 3,
        time: 5,
      }),
    ).toEqual({ lat: 4, lon: 9, accuracyM: 7, at: 5, headingDeg: 90, speedMps: 3 }));
});
