import { describe, expect, it } from 'vitest';
import type { Pharmacy, Status } from '../models/types';
import { toPharmacyView } from './to-pharmacy-view';

// Fiches fictives : uniquement pour les tests, jamais dans une version publiée.
const minimal: Pharmacy = {
  lpId: '01AAAAAAAAAAAAAAAAAAAAAAAA',
  refs: {},
  name: 'Pharmacie Test',
  aliases: [],
  lat: 4.05,
  lon: 9.7,
  phones: [],
  city: 'douala',
  sources: [{ name: 'OpenStreetMap', retrievedAt: '2026-12-13' }],
};
const full: Pharmacy = {
  ...minimal,
  phones: ['+237233421588', '+237699001122'],
  quartier: 'Akwa',
  street: 'Rue Joss',
  landmark: 'face Direction MTN',
  openingHours: '24/7',
  wheelchair: 'yes',
  website: 'https://exemple.cm',
  services: ['Garde de nuit'],
  verifiedAt: '2026-12-01',
};
const open: Status = { kind: 'ouverte', basis: 'horaires' };
const ctx = { status: null, distanceM: null };

describe('toPharmacyView', () => {
  it('fiche minimale : rien d’autre que le nom', () => {
    const v = toPharmacyView(minimal, ctx);
    expect(v.name).toBe('Pharmacie Test');
    expect(v.addressParts).toEqual([]);
    expect(v.addressLine).toBe('');
    expect(v.canCall).toBe(false);
    expect(v.phones).toEqual([]);
    expect(v).toMatchObject({
      badge: null,
      openingHours: null,
      h24: false,
      services: [],
      wheelchair: null,
      website: null,
      verifiedAt: null,
      distanceM: null,
    });
  });
  it('fiche complète : tout est visible, adresse composée dans l’ordre', () => {
    const v = toPharmacyView(full, { status: open, distanceM: 450 });
    expect(v.addressLine).toBe('Akwa, Rue Joss, face Direction MTN');
    expect(v).toMatchObject({
      canCall: true,
      h24: true,
      wheelchair: 'yes',
      website: 'https://exemple.cm',
      distanceM: 450,
    });
    expect(v.badge).toEqual(open);
    expect(v.services).toEqual(['Garde de nuit']);
    expect(v.verifiedAt).toBe('2026-12-01');
  });
  it.each([
    ['quartier', { quartier: undefined }, 'Rue Joss, face Direction MTN'],
    ['rue', { street: undefined }, 'Akwa, face Direction MTN'],
    ['repère', { landmark: undefined }, 'Akwa, Rue Joss'],
    ['chaînes vides', { quartier: '', street: '  ', landmark: undefined }, ''],
    ['valeurs factices', { quartier: 'N/A', street: 'null', landmark: '--' }, ''],
    ['doublons', { quartier: 'Akwa', street: 'akwa', landmark: undefined }, 'Akwa'],
  ])('adresse sans %s', (_n, patch, line) => {
    expect(toPharmacyView({ ...full, ...patch } as Pharmacy, ctx).addressLine).toBe(line);
  });
  it('« à confirmer » n’est jamais un badge', () => {
    const s: Status = { kind: 'a_confirmer', reason: 'no_hours' };
    expect(toPharmacyView(full, { status: s, distanceM: null }).badge).toBeNull();
    const g: Status = { kind: 'garde', until: 1, source: 's', retrievedAt: 'r' };
    expect(toPharmacyView(full, { status: g, distanceM: null }).badge).toEqual(g);
  });
  it('numéro invalide : pas de bouton d’appel', () => {
    expect(toPharmacyView({ ...full, phones: ['0612', '+33612345678'] }, ctx).canCall).toBe(false);
  });
  it('site web non http(s), service vide, date illisible : masqués', () => {
    const v = toPharmacyView(
      { ...full, website: 'javascript:alert(1)', services: ['', '  '], verifiedAt: 'bientôt' },
      ctx,
    );
    expect(v.website).toBeNull();
    expect(v.services).toEqual([]);
    expect(v.verifiedAt).toBeNull();
  });
  it('horaires 24/7 seulement si exactement 24/7', () => {
    expect(toPharmacyView({ ...full, openingHours: 'Mo-Su 00:00-24:00' }, ctx).h24).toBe(false);
  });
  it('distance inconnue ou invalide : masquée', () => {
    expect(toPharmacyView(full, { status: null, distanceM: Number.NaN }).distanceM).toBeNull();
  });
});
