import { describe, expect, it } from 'vitest';
import { applyQuarantine, closePairs, toConfirm } from './lib/quarantine.mjs';
import { checkApp } from './lib/validate-lib.mjs';

const ph = (lpId, name, over = {}) => ({
  lpId,
  name,
  city: 'douala',
  lat: 4 + Number(lpId) / 100,
  lon: 9.7,
  sources: [{ name: 'OpenStreetMap', retrievedAt: '2026-12-13T00:00:00Z' }],
  ...over,
});
const overture = { sources: [{ name: 'Overture Maps', retrievedAt: '2026-12-13T00:00:00Z' }] };
const heldIds = (list, d) => applyQuarantine(list, d).held.map((h) => h.pharmacy.lpId);

describe('mise en attente', () => {
  it('banque ou restaurant classés pharmacie par Overture seul : en attente', () =>
    expect(heldIds([ph('1', 'Afriland First Bank', overture), ph('2', 'Restaurant Le Rocher', overture)])).toEqual([
      '1',
      '2',
    ]));
  it('fautes de frappe et anglais : publiés', () =>
    expect(
      heldIds([
        ph('1', 'Phamacie Bayard', overture),
        ph('2', 'Phamarcie Athera', overture),
        ph('3', 'Deido Pharmacy', overture),
        ph('4', 'Pro-pharmacie', overture),
      ]),
    ).toEqual([]));
  it('nom sans « pharmacie » dans OpenStreetMap : publié, mais à confirmer', () => {
    const { published, held } = applyQuarantine([ph('1', 'La Providence')]);
    expect(held).toEqual([]);
    expect(toConfirm(published)).toHaveLength(1);
  });
  it('parapharmacie et vétérinaire : en attente, quelle que soit la source', () =>
    expect(heldIds([ph('1', 'Parapharmacie du Plateau'), ph('2', 'Capha Vet Sarl Pharmacie Vétérinaires')])).toEqual([
      '1',
      '2',
    ]));
  it('deux fiches au même point exact : les deux en attente', () =>
    expect(heldIds([ph('1', 'Pharmacie A', { lat: 4.05 }), ph('2', 'Pharmacie B', { lat: 4.05 })])).toEqual([
      '1',
      '2',
    ]));
  it('décision humaine : retient, ou remet en ligne avec une preuve', () => {
    const list = [ph('1', 'Pharmacie A'), ph('2', 'Laboratoires B', overture)];
    expect(heldIds(list, { hold: [{ lpId: '1', reason: 'fermée' }] })).toEqual(['1', '2']);
    expect(heldIds(list, { release: [{ lpId: '2', reason: 'vue', verifiedAt: '2027-01-10' }] })).toEqual([]);
    expect(applyQuarantine(list, { release: [{ lpId: '2' }] }).errors).toHaveLength(1);
  });
  it('doublons possibles à moins de 40 m', () =>
    expect(closePairs([ph('1', 'Pharmacie A', { lat: 4 }), ph('2', 'Pharmacie B', { lat: 4.0002 })])).toHaveLength(1));
});

describe('consignes à distance (data/app.json)', () => {
  const app = { minSupported: '1.0.0', disabled: [], notice: null };
  it('valide', () => expect(checkApp({ ...app, disabled: ['navigation'] })).toEqual([]));
  it('refuse une fonction inconnue : elle ne couperait rien', () =>
    expect(checkApp({ ...app, disabled: ['navigtion'] })[0]).toMatch(/inconnue/));
  it('refuse un message dans une seule langue', () =>
    expect(checkApp({ ...app, notice: { fr: 'Bonjour' } })).toHaveLength(1));
});
