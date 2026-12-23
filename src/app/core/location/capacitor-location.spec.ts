import { describe, expect, it } from 'vitest';
import { watchOptions } from './capacitor-location';

describe('watchOptions', () => {
  it("fixe l'intervalle Android : sans lui, le plugin n'envoie qu'une position toutes les 15 s", () => {
    expect(watchOptions(1000)).toMatchObject({ interval: 1000, minimumUpdateInterval: 1000 });
  });
});
