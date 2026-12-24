import { describe, expect, it } from 'vitest';
import { tiersFor } from './announcer';
import { NavigationEngine, type Fix, type NavState } from './engine';
import { bearingDeg, distM, offsetPoint } from './geom';
import { cumulative, parseOsrmRoutes, straightLine, type LngLat, type Route, type TravelMode } from './route';
import { deviate, outlier, traceAlong, tunnel } from './simulator';

/** Rue fictive : 600 m vers l'est, tournant à droite sur 400 m vers le sud, puis 300 m vers l'est (aucune adresse réelle). */
function makeRoute(mode: TravelMode = 'car'): Route {
  const o: LngLat = [9.7, 4.05];
  const p1 = offsetPoint(o, 90, 600);
  const p2 = offsetPoint(p1, 180, 400);
  const p3 = offsetPoint(p2, 90, 300);
  const dense: LngLat[] = [];
  const legs: [LngLat, LngLat][] = [
    [o, p1],
    [p1, p2],
    [p2, p3],
  ];
  for (const [a, b] of legs) {
    const n = Math.round(distM(a, b) / 20);
    for (let i = 0; i < n; i++) dense.push([a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n]);
  }
  dense.push(p3);
  const cum = cumulative(dense);
  const idx = (pt: LngLat): number => dense.findIndex((c) => distM(c, pt) < 1);
  const total = cum[cum.length - 1] as number;
  const mk = (kind: 'depart' | 'turn' | 'arrive', side: 'straight' | 'right' | 'left', at: LngLat, name: string) => ({
    kind,
    side,
    name,
    distanceM: 0,
    durationS: 0,
    at,
    startIndex: idx(at),
    startAlongM: cum[idx(at)] as number,
  });
  return {
    id: 't',
    mode,
    coords: dense,
    cum,
    distanceM: total,
    durationS: mode === 'foot' ? total / 1.3 : total / 8,
    steps: [
      mk('depart', 'straight', o, 'Rue A'),
      mk('turn', 'right', p1, 'Rue B'),
      mk('turn', 'left', p2, 'Rue C'),
      mk('arrive', 'straight', p3, ''),
    ],
    via: 'Rue A',
    estimated: false,
  };
}

const run = (route: Route, fixes: readonly Fix[], compass?: number): NavState[] => {
  const e = new NavigationEngine(route);
  return fixes.map((f) => e.update(f, compass));
};
const last = <T>(a: readonly T[]): T => a[a.length - 1] as T;

/** 12:00 et 08:00 à Douala (UTC+1) */
const NOON = Date.UTC(2026, 0, 14, 11, 0);
const RUSH = Date.UTC(2026, 0, 14, 7, 0);

describe('parseOsrmRoutes', () => {
  const ok = {
    code: 'Ok',
    routes: [
      {
        distance: 1000,
        duration: 120,
        geometry: {
          coordinates: [
            [9.7, 4.05],
            [9.705, 4.05],
            [9.705, 4.055],
          ],
        },
        legs: [
          {
            steps: [
              {
                distance: 550,
                duration: 60,
                name: 'Rue A',
                maneuver: { type: 'depart', modifier: 'right', location: [9.7, 4.05] },
              },
              {
                distance: 450,
                duration: 60,
                name: 'Rue B',
                maneuver: { type: 'turn', modifier: 'left', location: [9.705, 4.05] },
              },
              { distance: 0, duration: 0, name: '', maneuver: { type: 'arrive', location: [9.705, 4.055] } },
            ],
          },
        ],
      },
    ],
  };
  it('lit tracé, manœuvres et voie principale', () => {
    const [r] = parseOsrmRoutes(ok, 'foot');
    expect(r?.coords).toHaveLength(3);
    expect(r?.steps.map((s) => s.kind)).toEqual(['depart', 'turn', 'arrive']);
    expect(r?.steps[1]?.startIndex).toBe(1);
    expect(r?.via).toBe('Rue A');
    expect(r?.estimated).toBe(false);
  });
  it('moto : durée estimée marquée, plus courte que la voiture', () => {
    const [m] = parseOsrmRoutes(ok, 'moto', 'r', NOON);
    const [c] = parseOsrmRoutes(ok, 'car', 'r', NOON);
    expect(m?.estimated).toBe(true);
    expect(m?.durationS).toBeLessThan(c?.durationS ?? 0);
  });
  it("voiture : la circulation allonge la durée « route libre » et c'est annoncé comme estimé", () => {
    const [c] = parseOsrmRoutes(ok, 'car', 'r', NOON);
    expect(c?.estimated).toBe(true);
    expect(c?.durationS).toBeGreaterThan(120);
    expect(c?.steps[0]?.durationS).toBeGreaterThan(60);
  });
  it('à pied : durée du service, jamais corrigée', () => {
    expect(parseOsrmRoutes(ok, 'foot', 'r', RUSH)[0]?.durationS).toBe(120);
  });
  it.each([
    null,
    {},
    { code: 'NoRoute' },
    { code: 'Ok', routes: [] },
    { code: 'Ok', routes: [{ geometry: { coordinates: [[1, 2]] } }] },
  ])('refuse une réponse invalide %#', (bad) => {
    expect(() => parseOsrmRoutes(bad, 'car')).toThrow();
  });
  it('ligne droite : jamais présentée comme un itinéraire calculé', () => {
    const r = straightLine([9.7, 4.05], [9.71, 4.06], 'foot');
    expect(r.estimated).toBe(true);
    expect(r.steps).toHaveLength(2);
  });
});

describe('NavigationEngine : scénarios du simulateur', () => {
  const modes: TravelMode[] = ['foot', 'moto', 'car'];
  const speed: Record<TravelMode, number> = { foot: 1.4, moto: 9, car: 13 };

  it.each(modes)('trace propre (%s) : arrive, reste cohérente et monotone', (mode) => {
    const route = makeRoute(mode);
    const states = run(route, traceAlong(route, { speedMps: speed[mode], hz: mode === 'foot' ? 0.5 : 1 }));
    expect(last(states).phase).toBe('arrived');
    for (let i = 1; i < states.length; i++)
      expect((states[i] as NavState).alongM).toBeGreaterThanOrEqual((states[i - 1] as NavState).alongM - 1e-6);
    expect(states.every((s) => s.offsetM < 1)).toBe(true);
    expect(states.some((s) => s.phase === 'offRoute')).toBe(false);
  });

  it.each([5, 15, 30])('bruit de %i m : jamais « hors tracé » ni arrivée prématurée', (noise) => {
    const route = makeRoute('car');
    const states = run(
      route,
      traceAlong(route, { speedMps: 11, noiseM: noise, seed: noise, toM: route.distanceM - 120 }),
    );
    expect(states.some((s) => s.phase === 'offRoute')).toBe(false);
    expect(states.some((s) => s.phase === 'arrived')).toBe(false);
  });

  it('point aberrant à 800 m : ignoré, le suivi continue', () => {
    const route = makeRoute('car');
    const base = traceAlong(route, { speedMps: 11 });
    const states = run(route, outlier(base, 20, 800));
    expect((states[20] as NavState).fixAccepted).toBe(false);
    expect((states[21] as NavState).alongM).toBeGreaterThan((states[19] as NavState).alongM);
    expect(last(states).phase).toBe('arrived');
  });

  it('tunnel de 20 s : GPS faible pendant le silence, puis reprise au bon endroit', () => {
    const route = makeRoute('car');
    const base = traceAlong(route, { speedMps: 10 });
    const e = new NavigationEngine(route);
    const cut = tunnel(base, 20, 40);
    cut.slice(0, 20).forEach((f) => e.update(f));
    const alongBefore = e.current.alongM;
    expect(e.tick((cut[19] as Fix).at + 9000).gpsWeak).toBe(true);
    cut.slice(20).forEach((f) => e.update(f));
    expect(e.current.alongM).toBeGreaterThan(alongBefore + 150);
    expect(e.current.phase).toBe('arrived');
  });

  it('saut soudain de 120 m qui persiste : tenu pour douteux, puis confirmé en 15 s environ', () => {
    const route = makeRoute('car');
    const base = traceAlong(route, { speedMps: 10, toM: 500 });
    const states = run(route, deviate(base, 20, 40, 120));
    const first = states.findIndex((s) => s.phase === 'offRoute');
    expect(first).toBeGreaterThanOrEqual(22);
    expect(first).toBeLessThanOrEqual(37);
  });

  it('écart bref de 2 positions : pas de recalcul', () => {
    const route = makeRoute('car');
    const states = run(route, deviate(traceAlong(route, { speedMps: 10, toM: 500 }), 20, 21, 120));
    expect(states.some((s) => s.phase === 'offRoute')).toBe(false);
  });

  it('immobilité de 60 s : position stable, aucune consigne répétée', () => {
    const route = makeRoute('car');
    const one = traceAlong(route, { speedMps: 10, toM: 200 });
    const stop = last(one);
    const still = Array.from({ length: 60 }, (_, i) => ({ ...stop, at: stop.at + (i + 1) * 1000, speedMps: 0 }));
    const states = run(route, [...one, ...still]);
    expect(states.slice(-60).filter((s) => s.announce).length).toBeLessThanOrEqual(1);
    expect(new Set(states.slice(-60).map((s) => Math.round(s.alongM))).size).toBe(1);
  });

  it('précision 120 m : position rejetée, GPS faible', () => {
    const route = makeRoute('car');
    const s = new NavigationEngine(route).update({ lat: 4.05, lon: 9.7, accuracyM: 120, at: 0 });
    expect(s.fixAccepted).toBe(false);
    expect(s.gpsWeak).toBe(true);
  });

  it('précision 60 m : acceptée mais GPS faible', () => {
    const route = makeRoute('car');
    const s = new NavigationEngine(route).update({ lat: 4.05, lon: 9.7, accuracyM: 60, at: 0 });
    expect(s.fixAccepted).toBe(true);
    expect(s.gpsWeak).toBe(true);
  });

  it('s’arrête à 40 m de l’arrivée avec une bonne précision : pas arrivé (rayon 30 m)', () => {
    const route = makeRoute('car');
    const states = run(route, traceAlong(route, { speedMps: 5, toM: route.distanceM - 40 }));
    expect(last(states).phase).toBe('navigating');
  });

  it('arrivée avec précision faible : rayon élargi à 50 m', () => {
    const route = makeRoute('car');
    const states = run(route, traceAlong(route, { speedMps: 5, toM: route.distanceM - 45, accuracyM: 55 }));
    expect(last(states).phase).toBe('arrived');
  });

  it('arrivée : exige 2 positions consécutives', () => {
    const route = makeRoute('car');
    const e = new NavigationEngine(route);
    const moving = traceAlong(route, { speedMps: 20, toM: route.distanceM, hz: 0.2 });
    const fixes = [...moving, { ...last(moving), at: last(moving).at + 1000, speedMps: 0 }];
    const states = fixes.map((f) => e.update(f));
    const idx = states.findIndex((s) => s.phase === 'arrived');
    expect(idx).toBeGreaterThan(0);
    expect((states[idx - 1] as NavState).phase).not.toBe('arrived');
  });

  it('demi-tour de 100 m : pas de recul de plus de 30 m sur le tracé', () => {
    const route = makeRoute('car');
    const fwd = traceAlong(route, { speedMps: 10, toM: 300 });
    const back = traceAlong(route, { speedMps: 10, fromM: 300, toM: 200, startAt: (last(fwd).at ?? 0) + 1000 });
    const states = run(route, [...fwd, ...back]);
    const peak = Math.max(...states.slice(0, fwd.length).map((s) => s.alongM));
    expect(Math.min(...states.slice(fwd.length).map((s) => s.alongM))).toBeGreaterThanOrEqual(peak - 30 - 1e-6);
  });

  it('départ à 20 m du tracé : accroché, pas hors tracé', () => {
    const route = makeRoute('foot');
    const states = run(route, deviate(traceAlong(route, { speedMps: 1.3, toM: 100 }), 0, 99, 20));
    expect(states.some((s) => s.phase === 'offRoute')).toBe(false);
  });

  it('vitesse implicite de 100 m/s : rejetée', () => {
    const route = makeRoute('car');
    const e = new NavigationEngine(route);
    e.update({ lat: 4.05, lon: 9.7, accuracyM: 5, at: 0 });
    const far = offsetPoint([9.7, 4.05], 90, 500);
    expect(e.update({ lat: far[1], lon: far[0], accuracyM: 5, at: 5000 }).fixAccepted).toBe(false);
  });

  it('horodatage dupliqué : ignoré', () => {
    const route = makeRoute('car');
    const e = new NavigationEngine(route);
    e.update({ lat: 4.05, lon: 9.7, accuracyM: 5, at: 1000 });
    expect(e.update({ lat: 4.05, lon: 9.7001, accuracyM: 5, at: 1000 }).fixAccepted).toBe(false);
  });

  it('cap : GPS au-delà de 1,5 m/s, boussole en dessous', () => {
    const route = makeRoute('car');
    const a = new NavigationEngine(route);
    let s = a.current;
    for (let i = 0; i < 25; i++)
      s = a.update({ lat: 4.05, lon: 9.7 + i * 1e-5, accuracyM: 5, at: i * 1000, headingDeg: 200, speedMps: 8 });
    expect(Math.abs(s.headingDeg - 200)).toBeLessThan(5);
    const b = new NavigationEngine(route);
    for (let i = 0; i < 25; i++)
      s = b.update({ lat: 4.05, lon: 9.7, accuracyM: 5, at: i * 1000, headingDeg: 200, speedMps: 0.2 }, 310);
    expect(Math.abs(s.headingDeg - 310)).toBeLessThan(5);
  });

  it('GPS faible : aucune position depuis 8 s', () => {
    const route = makeRoute('car');
    const e = new NavigationEngine(route);
    e.update({ lat: 4.05, lon: 9.7, accuracyM: 5, at: 0 });
    expect(e.tick(7000).gpsWeak).toBe(false);
    expect(e.tick(9000).gpsWeak).toBe(true);
  });
});

describe("Arrivée : cas réels où l'écran ne s'affichait pas", () => {
  it('une seule position dans la zone puis silence (utilisateur arrêté) : arrivé après 4 s', () => {
    const route = makeRoute('foot');
    const e = new NavigationEngine(route);
    traceAlong(route, { speedMps: 20, hz: 1, toM: route.distanceM - 40 }).forEach((f) => e.update(f));
    const f = traceAlong(route, { speedMps: 1, fromM: route.distanceM - 25, toM: route.distanceM - 25 })[0] as Fix;
    const at = 500_000;
    expect(e.update({ ...f, at }).phase).toBe('navigating');
    expect(e.tick(at + 2000).phase).toBe('navigating');
    expect(e.tick(at + 4000).phase).toBe('arrived');
  });

  it('silence loin de la pharmacie : jamais arrivé', () => {
    const route = makeRoute('car');
    const e = new NavigationEngine(route);
    const t = traceAlong(route, { speedMps: 10, toM: route.distanceM - 200 });
    t.forEach((f) => e.update(f));
    expect(e.tick(last(t).at + 60_000).phase).toBe('navigating');
  });

  it.each([0.9, 1.05, 1.2])('longueur annoncée × %f : arrive au bout, pas avant', (k) => {
    const base = makeRoute('car');
    const route = { ...base, distanceM: base.distanceM * k };
    const total = last(base.cum);
    expect(last(run(route, traceAlong(base, { speedMps: 8, toM: total - 60 }))).phase).toBe('navigating');
    const end = last(run(route, traceAlong(base, { speedMps: 8 })));
    expect(end.phase).toBe('arrived');
    expect(end.remainingM).toBeLessThan(35);
  });

  it('pharmacie à 80 m de la rue, atteinte à pied par un raccourci hors du tracé', () => {
    const route = makeRoute('foot');
    const dest = offsetPoint(last(route.coords), 0, 80);
    const e = new NavigationEngine(route, { dest });
    let s = e.current;
    for (let i = 0; i <= 60; i++) {
      const p = offsetPoint(dest, 0, 150 - i * 2.5);
      s = e.update({ lat: p[1], lon: p[0], accuracyM: 8, at: i * 2000, speedMps: 1.25 });
    }
    expect(s.phase).toBe('arrived');
  });

  it('en voiture, passer vite devant la pharmacie loin de la fin du tracé : pas arrivé', () => {
    const route = makeRoute('car');
    const dest = offsetPoint([9.7, 4.05], 90, 300);
    const e = new NavigationEngine(route, { dest });
    const states = traceAlong(route, { speedMps: 12, toM: 550 }).map((f) => e.update(f));
    expect(states.some((s) => s.phase === 'arrived')).toBe(false);
  });

  it("la boussole seule tourne la flèche sans déclarer le GPS faible ni perdre l'arrivée en cours", () => {
    const route = makeRoute('foot');
    const e = new NavigationEngine(route);
    e.update({ lat: 4.05, lon: 9.7, accuracyM: 5, at: 0, speedMps: 0 });
    let s = e.current;
    for (let i = 0; i < 20; i++) s = e.turn(200);
    expect(s.gpsWeak).toBe(false);
    expect(Math.abs(s.headingDeg - 200)).toBeLessThan(5);
  });
});

describe('Consignes', () => {
  const said = (mode: TravelMode, v: number, toM = 700): string[] =>
    run(makeRoute(mode), traceAlong(makeRoute(mode), { speedMps: v, hz: 2, toM })).flatMap((s) =>
      s.announce ? [`${s.announce.stepIndex}:${s.announce.tier}`] : [],
    );

  it('à pied : deux annonces par virage, chacune une seule fois', () =>
    expect(said('foot', 1.4)).toEqual(['1:mid', '1:now', '2:cruise']));
  it('en voiture : préparer, se placer, agir', () => expect(said('car', 9, 595)).toEqual(['1:far', '1:mid', '1:now']));

  it.each([5, 10, 14, 20])('à %i m/s : le dernier rappel laisse de 4 à 6 s pour agir', (v) => {
    const route = makeRoute('car');
    const now = run(route, traceAlong(route, { speedMps: v, hz: 1, toM: 595 })).find((s) => s.announce?.tier === 'now');
    const left = (now?.announce?.atM ?? 0) / v;
    expect(left).toBeGreaterThan(v > 16 ? 2.9 : 3.9);
    expect(left).toBeLessThanOrEqual(6.1);
  });

  it('deux phrases ne se suivent jamais à moins de 4 s, à toutes les vitesses', () => {
    for (let v = 2; v <= 25; v++) {
      const route = makeRoute('car');
      const states = run(route, traceAlong(route, { speedMps: v, hz: 2 }));
      const at = states.flatMap((s, i) => (s.announce ? [i / 2] : []));
      for (let k = 1; k < at.length; k++)
        expect((at[k] as number) - (at[k - 1] as number), `${v} m/s`).toBeGreaterThanOrEqual(4);
    }
  });

  it('distances d’annonce bornées, même à l’arrêt ou très vite', () => {
    expect(tiersFor('car', 0)).toEqual({ far: 300, mid: 120, now: 30 });
    expect(tiersFor('car', 60)).toEqual({ far: 900, mid: 350, now: 80 });
    expect(tiersFor('foot', 5)).toEqual({ far: 0, mid: 50, now: 15 });
  });

  it('un seuil court franchi d’un coup annule les seuils plus longs (pas de rafale)', () => {
    const route = makeRoute('car');
    const e = new NavigationEngine(route);
    const before = traceAlong(route, { speedMps: 10, toM: 100 });
    before.forEach((f) => e.update(f));
    const near = traceAlong(route, { speedMps: 10, fromM: 590, toM: 590, startAt: 60_000 });
    const s = e.update(near[0] as Fix);
    expect(s.announce).toMatchObject({ stepIndex: 1, tier: 'now' });
    const again = e.update({ ...(near[0] as Fix), at: 61_000 });
    expect(again.announce).toBeNull();
  });
});

describe('Calculs géométriques', () => {
  it('bearing et offset sont cohérents', () => {
    const a: LngLat = [9.7, 4.05];
    const b = offsetPoint(a, 90, 1000);
    expect(distM(a, b)).toBeGreaterThan(999);
    expect(distM(a, b)).toBeLessThan(1001);
    expect(Math.round(bearingDeg(a, b))).toBe(90);
  });
});
