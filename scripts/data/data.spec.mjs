import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { classify, missingFromSources, reconcile } from './lib/match.mjs';
import { isValidPhone, nameKey, normalizeName, normalizePhones, similarity } from './lib/normalize.mjs';
import { applyOverrides } from './lib/overrides.mjs';
import { buildPublication, sha256 } from './lib/publish-lib.mjs';
import { fromOsm, fromOverture } from './lib/sources.mjs';
import { checkHolidays, dropGuard, validateDuty, validatePharmacies } from './lib/validate-lib.mjs';
import { ulid } from './lib/ulid.mjs';

const osm = JSON.parse(readFileSync(new URL('./fixtures/osm-sample.json', import.meta.url), 'utf8'));
const ov = JSON.parse(readFileSync(new URL('./fixtures/overture-sample.geojson', import.meta.url), 'utf8'));
const T = '2026-12-13T08:00:00Z';
const rawRecords = () =>
  [
    ...osm.elements.map((e) => fromOsm(e, T)).filter(Boolean),
    ...ov.features.map((f) => fromOverture(f, T)).filter(Boolean),
  ].filter((r) => r.city);
let counter = 0;
const seqMint = () => `01${String(++counter).padStart(24, '0').replace(/0/g, 'A')}`.slice(0, 26);

describe('normalisation', () => {
  it.each([
    ['PHARMACIE DU CENTRE', 'Pharmacie du Centre'],
    ['Ph. Bêta', 'Pharmacie Bêta'],
    ['  pharmacie   saint-paul ', 'Pharmacie Saint-Paul'],
    ['Pharmacie de l’Avenue', 'Pharmacie de l’Avenue'],
  ])('nom %s', (i, o) => expect(normalizeName(i)).toBe(o));
  it.each([
    ['+237 233 42 15 88', ['+237233421588']],
    ['233421588', ['+237233421588']],
    ['00237699887766', ['+237699887766']],
    ['(237) 6 99 88 77 66', ['+237699887766']],
    ['+237233421588; 699887766', ['+237233421588', '+237699887766']],
    ['233421588 / 233421588', ['+237233421588']],
    ['12345', []],
    ['+33 1 23 45 67 89', []],
    ['133421588', []],
    [undefined, []],
  ])('téléphone %s', (i, o) => expect(normalizePhones(i)).toEqual(o));
  it('E.164 valide', () => {
    expect(isValidPhone('+237233421588')).toBe(true);
    expect(isValidPhone('+237133421588')).toBe(false);
    expect(isValidPhone('237233421588')).toBe(false);
  });
  it('similarité', () => {
    expect(similarity('Pharmacie du Centre', 'PHARMACIE DU CENTRE')).toBe(1);
    expect(similarity('Pharmacie du Centre', 'Pharmacie du Centre Akwa')).toBeGreaterThan(0.85);
    expect(similarity('Pharmacie du Centre', 'Boulangerie Dupont')).toBeLessThan(0.5);
    expect(nameKey('Pharmacie Deïdo')).toBe('pharmacie deido');
  });
});

describe('contrats des sources', () => {
  it('OSM : nom, téléphones, ville, centre des ways', () => {
    const recs = osm.elements.map((e) => fromOsm(e, T));
    expect(recs[0]).toMatchObject({
      source: 'osm',
      ref: 'node/1001',
      name: 'Pharmacie Test Alpha',
      city: 'douala',
      phones: ['+237233421588', '+237671234567'],
      openingHours: 'Mo-Sa 08:00-20:00',
    });
    expect(recs[1]).toMatchObject({ ref: 'way/2002', name: 'Pharmacie Bêta Test', lat: 4.06 });
    expect(recs[2]).toBeNull(); // sans nom
    expect(recs[3].city).toBeNull(); // hors emprise
  });
  it('Overture : filtre confiance et catégorie', () => {
    const recs = ov.features.map((f) => fromOverture(f, T));
    expect(recs[0]).toMatchObject({ source: 'overture', ref: 'ov-1', phones: ['+237699887766'] });
    expect(recs[1]).toBeNull();
    expect(recs[2]).toBeNull();
  });
});

describe('rapprochement', () => {
  it('classe selon distance et similarité', () => {
    const a = { lat: 4.05, lon: 9.7, name: 'Pharmacie du Centre' };
    expect(classify(a, { lat: 4.05003, lon: 9.70003, name: 'Pharmacie du Centre' })).toBe('match');
    expect(classify(a, { lat: 4.0501, lon: 9.7, name: 'Pharmacie Centrale Moderne' })).toBe('review');
    expect(classify(a, { lat: 4.0501, lon: 9.7, name: 'Boulangerie' })).toBe('no');
    expect(classify(a, { lat: 4.06, lon: 9.7, name: 'Pharmacie du Centre' })).toBe('no'); // > 80 m
  });
  it('fusionne OSM et Overture proches, complète les téléphones', () => {
    const { pharmacies } = reconcile(rawRecords(), { entries: [] }, { now: 1, mint: seqMint });
    expect(pharmacies).toHaveLength(2);
    const alpha = pharmacies.find((p) => p.name === 'Pharmacie Test Alpha');
    expect(alpha.refs).toEqual({ osm: 'node/1001', overture: 'ov-1' });
    expect(alpha.phones).toEqual(['+237233421588', '+237671234567', '+237699887766']);
    expect(alpha.sources.map((s) => s.name)).toEqual(['OpenStreetMap', 'Overture Maps']);
  });
  it('identifiants stables entre deux exécutions', () => {
    const first = reconcile(rawRecords(), { entries: [] }, { now: 1000 });
    const second = reconcile(rawRecords(), first.registry, { now: 999_999_999 });
    expect(second.pharmacies.map((p) => p.lpId)).toEqual(first.pharmacies.map((p) => p.lpId));
    expect(second.registry.entries).toHaveLength(first.registry.entries.length);
  });
  it('un lpId n’est jamais réutilisé pour une autre fiche', () => {
    const first = reconcile(rawRecords().slice(0, 1), { entries: [] }, { now: 1 });
    const second = reconcile(rawRecords(), first.registry, { now: 2 });
    const ids = second.registry.entries.map((e) => e.lpId);
    expect(new Set(ids).size).toBe(ids.length);
  });
  it('fiche disparue : signalée, pas supprimée', () => {
    const first = reconcile(rawRecords(), { entries: [] }, { now: 1 });
    const second = reconcile(rawRecords().slice(0, 1), first.registry, { now: 2 });
    expect(missingFromSources(second.registry, second.pharmacies)).toHaveLength(1);
  });
  it('entre 0,6 et 0,85 : file de revue, aucune fusion', () => {
    const recs = [
      {
        source: 'osm',
        ref: 'n/1',
        name: 'Pharmacie du Centre',
        aliases: [],
        lat: 4.05,
        lon: 9.7,
        phones: [],
        city: 'douala',
        retrievedAt: T,
      },
      {
        source: 'overture',
        ref: 'o1',
        name: 'Pharmacie Centrale Moderne',
        aliases: [],
        lat: 4.0501,
        lon: 9.7,
        phones: [],
        city: 'douala',
        retrievedAt: T,
      },
    ];
    const r = reconcile(recs, { entries: [] }, { now: 1 });
    expect(r.pharmacies).toHaveLength(2);
    expect(r.review).toHaveLength(1);
  });
});

const ph = (over = {}) => ({
  lpId: ulid(1, Buffer.alloc(10, 7)),
  refs: {},
  name: 'Pharmacie Test',
  aliases: [],
  lat: 4.05,
  lon: 9.7,
  phones: ['+237233421588'],
  city: 'douala',
  sources: [{ name: 'test', retrievedAt: T }],
  ...over,
});

describe('validation (bloquante)', () => {
  it('accepte une fiche valide', () => expect(validatePharmacies([ph()]).errors).toEqual([]));
  it('refuse un lpId invalide', () => expect(validatePharmacies([ph({ lpId: 'abc' })]).errors).toHaveLength(1));
  it('refuse un téléphone mal formé', () =>
    expect(validatePharmacies([ph({ phones: ['233421588'] })]).errors).toHaveLength(1));
  it('refuse un point hors de la ville', () =>
    expect(validatePharmacies([ph({ lat: 3.0 })]).errors[0]).toMatch(/hors de l'emprise/));
  it('refuse un lpId en double', () => expect(validatePharmacies([ph(), ph()]).errors[0]).toMatch(/double/));
  it('retire un numéro partagé des deux fiches et signale', () => {
    const a = ph({ lpId: ulid(1, Buffer.alloc(10, 1)) });
    const b = ph({ lpId: ulid(1, Buffer.alloc(10, 2)), lat: 4.06 });
    const r = validatePharmacies([a, b]);
    expect(r.warnings).toHaveLength(1);
    expect(r.pharmacies.every((p) => p.phones.length === 0)).toBe(true);
  });
});

describe('gardes', () => {
  const id = ph().lpId;
  const cov = (over = {}) => ({
    id: 'C1',
    city: 'douala',
    start: '2026-12-14T08:00:00+01:00',
    end: '2026-12-21T08:00:00+01:00',
    source: { name: 'Source', authorization: 'ref-accord-1', retrievedAt: T },
    ...over,
  });
  it('valide', () =>
    expect(
      validateDuty({ coverages: [cov()], duties: [{ coverageId: 'C1', lpId: id }] }, new Set([id])).errors,
    ).toEqual([]));
  it('refuse sans autorisation', () =>
    expect(
      validateDuty({ coverages: [cov({ source: { name: 'S', retrievedAt: T } })], duties: [] }, new Set()).errors
        .length,
    ).toBeGreaterThan(0));
  it('refuse une autorisation vide', () =>
    expect(
      validateDuty(
        { coverages: [cov({ source: { name: 'S', authorization: '   ', retrievedAt: T } })], duties: [] },
        new Set(),
      ).errors.length,
    ).toBeGreaterThan(0));
  it('refuse end <= start', () =>
    expect(
      validateDuty({ coverages: [cov({ end: '2026-12-14T08:00:00+01:00' })], duties: [] }, new Set()).errors[0],
    ).toMatch(/end <= start/));
  it('refuse un lpId inconnu', () =>
    expect(validateDuty({ coverages: [cov()], duties: [{ coverageId: 'C1', lpId: id }] }, new Set()).errors[0]).toMatch(
      /inconnu/,
    ));
  it('refuse une couverture inconnue', () =>
    expect(validateDuty({ coverages: [], duties: [{ coverageId: 'X', lpId: id }] }, new Set([id])).errors[0]).toMatch(
      /inconnue/,
    ));
  it('refuse un fuseau autre que +01:00', () =>
    expect(
      validateDuty({ coverages: [cov({ start: '2026-12-14T08:00:00Z' })], duties: [] }, new Set()).errors.length,
    ).toBeGreaterThan(0));
});

describe('protection et jours fériés', () => {
  it('chute > 20 % bloque', () => expect(dropGuard({ douala: 100 }, { douala: 79 })).toHaveLength(1));
  it('chute <= 20 % passe', () => expect(dropGuard({ douala: 100 }, { douala: 80 })).toEqual([]));
  it('ville vide avant : pas de blocage', () => expect(dropGuard({ douala: 0 }, { douala: 0 })).toEqual([]));
  it('année absente = alerte', () =>
    expect(checkHolidays({ years: { 2026: { complete: false, dates: [] } } }, [2026, 2027])).toEqual([
      'jours fériés : année 2027 absente',
    ]));
});

describe('corrections', () => {
  const p = ph();
  it('applique une correction documentée', () => {
    const r = applyOverrides(
      [p],
      [
        `overrides:\n  - lpId: '${p.lpId}'\n    set: { phones: ['+237699887766'] }\n    reason: vérifié par rappel\n    verifiedAt: '2026-12-13'\n`,
      ],
    );
    expect(r.pharmacies[0].phones).toEqual(['+237699887766']);
    expect(r.pharmacies[0].verifiedAt).toBe('2026-12-13');
  });
  it('refuse un lpId non quoté (lu comme nombre)', () => {
    expect(
      applyOverrides(
        [p],
        ['overrides:\n  - lpId: 01234567890123456789012345\n    set: { name: X }\n    reason: r\n    verifiedAt: x\n'],
      ).errors[0],
    ).toMatch(/guillemets/);
  });
  it('refuse sans raison', () =>
    expect(applyOverrides([p], [`overrides:\n  - lpId: '${p.lpId}'\n    set: { name: X }\n`]).errors).toHaveLength(1));
  it('refuse un champ non autorisé', () =>
    expect(
      applyOverrides(
        [p],
        [`overrides:\n  - lpId: '${p.lpId}'\n    set: { lat: 1 }\n    reason: r\n    verifiedAt: '2026-12-13'\n`],
      ).errors[0],
    ).toMatch(/non autorisé/));
});

describe('publication', () => {
  it('manifeste cohérent avec les fichiers, noms avec empreinte', () => {
    const { files, manifest } = buildPublication({
      pharmacies: [ph()],
      duty: { coverages: [], duties: [] },
      holidays: { years: {} },
      emergency: { numbers: [] },
      generatedAt: T,
      version: 'v1',
      app: { minSupported: '1.0.0', latest: '1.0.0', disabled: [] },
    });
    expect(manifest.files).toHaveLength(5);
    for (const f of files) {
      const entry = manifest.files.find((m) => m.path === f.name);
      expect(entry.sha256).toBe(sha256(f.body));
      expect(f.name).toMatch(/^[a-z]+\.[0-9a-f]{8}\.json$/);
    }
  });
});
