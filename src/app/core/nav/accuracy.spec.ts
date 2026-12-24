import { describe, expect, it } from 'vitest';
import { SmoothPose } from './smooth-pose';
import { headingFrom } from './compass.service';
import { NavigationEngine, type Fix } from './engine';
import reference from './geodesic-reference.json';
import { angleDiff, bearingDeg, distM, offsetPoint, pointAlong } from './geom';
import { cumulative, parseOsrmRoutes, type LngLat, type Route } from './route';
import { prng, traceAlong } from './simulator';

/** Exactitude des positions et de l'avancement, comparés à une vérité connue. */
const O: LngLat = [9.7, 4.05];

function routeThrough(corners: LngLat[]): Route {
  const coords: LngLat[] = [];
  corners.slice(1).forEach((b, k) => {
    const a = corners[k] as LngLat;
    for (let i = 0; i < 10; i++) coords.push([a[0] + ((b[0] - a[0]) * i) / 10, a[1] + ((b[1] - a[1]) * i) / 10]);
  });
  coords.push(corners.at(-1) as LngLat);
  const cum = cumulative(coords);
  const total = cum.at(-1) as number;
  const step = (kind: 'depart' | 'arrive', i: number) => ({
    kind,
    side: 'straight' as const,
    name: '',
    distanceM: 0,
    durationS: 0,
    at: coords[i] as LngLat,
    startIndex: i,
    startAlongM: cum[i] as number,
  });
  return {
    id: 'a',
    mode: 'car',
    coords,
    cum,
    distanceM: total,
    durationS: total / 8,
    steps: [step('depart', 0), step('arrive', coords.length - 1)],
    via: '',
    estimated: false,
  };
}
const walk = (...legs: [number, number][]): Route =>
  routeThrough(legs.reduce<LngLat[]>((c, [b, m]) => [...c, offsetPoint(c.at(-1) as LngLat, b, m)], [O]));

const STRAIGHT = walk([90, 1000]);
/** Deux chaussées à 12 m l'une de l'autre, parcourues en sens inverse. */
const BACK = walk([90, 500], [0, 12], [270, 500], [0, 300]);
/** Le trajet recoupe son propre début. */
const LOOP = walk([90, 400], [0, 300], [270, 200], [180, 500]);

describe('géométrie comparée à GeographicLib (WGS84)', () => {
  it.each(reference as number[][])('%f,%f → %f,%f : %f m', (lon1, lat1, lon2, lat2, m, az) => {
    const a: LngLat = [lon1 as number, lat1 as number];
    const b: LngLat = [lon2 as number, lat2 as number];
    const want = m as number;
    expect(Math.abs(distM(a, b) - want)).toBeLessThan(want <= 20_000 ? 0.02 : want * 2e-5);
    if (want >= 100 && want <= 20_000) expect(Math.abs(angleDiff(bearingDeg(a, b), az as number))).toBeLessThan(0.02);
  });
});

describe('avancement', () => {
  it.each([
    ['aller-retour', BACK, 8],
    ['aller-retour', BACK, 15],
    ['boucle', LOOP, 8],
    ['boucle', LOOP, 15],
  ] as const)('%s, GPS bruité (%#) : jamais projeté sur un autre passage', (_, route, noise) => {
    const total = route.cum.at(-1) as number;
    const errors: number[] = [];
    for (let seed = 1; seed <= 30; seed++) {
      const e = new NavigationEngine(route);
      const rnd = prng(seed + 100);
      traceAlong(route, { speedMps: 10, noiseM: noise, seed, accuracyM: noise }).forEach((f, i) => {
        // Vitesse GPS elle aussi imparfaite (± 0,5 m/s) et cap à ± 10°.
        const s = e.update({
          ...f,
          speedMps: 9.5 + rnd(),
          headingDeg: ((f.headingDeg as number) + rnd() * 20 + 350) % 360,
        });
        if (s.phase !== 'arrived') errors.push(Math.abs(s.alongM - Math.min(i * 10, total)));
      });
    }
    errors.sort((a, b) => a - b);
    expect(errors[Math.floor(errors.length * 0.95)]).toBeLessThan(10);
    expect(errors.at(-1)).toBeLessThan(40);
  });

  it('distance restante + distance parcourue = longueur du tracé, et la destination est à la distance restante', () => {
    const e = new NavigationEngine({ ...LOOP, distanceM: LOOP.distanceM * 1.05 });
    for (const f of traceAlong(LOOP, { speedMps: 10, toM: 900 })) {
      const s = e.update(f);
      expect(s.alongM + s.remainingM).toBeCloseTo(LOOP.cum.at(-1) as number, 6);
      expect(s.distToNextM).toBeCloseTo(s.remainingM, 6);
      expect(distM(s.snapped, pointAlong(LOOP, s.alongM))).toBeLessThan(0.01);
    }
  });

  it('avancement faussé puis positions justes : se rétablit au lieu de rester bloqué', () => {
    const e = new NavigationEngine(STRAIGHT);
    const at = (m: number, t: number): Fix => ({
      ...(traceAlong(STRAIGHT, { speedMps: 5, fromM: m, toM: m })[0] as Fix),
      accuracyM: 5,
      at: t,
    });
    e.update(at(300, 0));
    for (let i = 1; i <= 12; i++) e.update(at(100 + i * 5, i * 1000));
    expect(Math.abs(e.current.alongM - 160)).toBeLessThan(3);
  });

  it('contresens : signalé pour recalcul, avec la vraie position', () => {
    const e = new NavigationEngine(STRAIGHT);
    let s = e.current;
    for (let i = 0; i <= 40; i++) {
      const m = i <= 20 ? i * 10 : 400 - i * 10;
      const f = traceAlong(STRAIGHT, { speedMps: 10, fromM: m, toM: m })[0] as Fix;
      s = e.update({ ...f, at: i * 1000, headingDeg: i <= 20 ? 90 : 270 });
      if (i === 20) expect(s.phase).toBe('navigating');
    }
    expect(s.phase).toBe('offRoute');
    expect(s.alongM).toBeLessThan(5);
  });

  it('téléphone qui annonce toujours 0 m/s en roulant : l’avancement suit quand même', () => {
    const e = new NavigationEngine(STRAIGHT);
    const fixes = traceAlong(STRAIGHT, { speedMps: 10, toM: 800, accuracyM: 10 });
    fixes.forEach((f) => e.update({ ...f, speedMps: 0, headingDeg: null }));
    expect(e.current.alongM).toBeGreaterThan(795);
    expect(e.current.speedMps).toBeCloseTo(10, 0);
  });

  it('première position fausse de 2 km : corrigée dès la deuxième position juste', () => {
    const e = new NavigationEngine(STRAIGHT);
    const far = offsetPoint(O, 0, 2000);
    e.update({ lon: far[0], lat: far[1], accuracyM: 20, at: 0 });
    const good = traceAlong(STRAIGHT, { speedMps: 10, toM: 20, startAt: 1000 });
    const states = good.map((f) => e.update(f));
    expect(states[1]?.fixAccepted).toBe(true);
    expect(states[1]?.alongM).toBeCloseTo(10, 0);
  });

  it('silence du GPS en roulant : prolongé 10 s au plus, jamais au-delà du prochain virage', () => {
    const e = new NavigationEngine(STRAIGHT);
    const fixes = traceAlong(STRAIGHT, { speedMps: 10, toM: 500 });
    fixes.forEach((f) => e.update(f));
    const t = (fixes.at(-1) as Fix).at;
    expect(e.tick(t + 1000).alongM).toBeCloseTo(500, 0);
    expect(e.tick(t + 4000).alongM).toBeCloseTo(540, 0);
    expect(e.tick(t + 60_000)).toMatchObject({ gpsWeak: true, speedMps: null, phase: 'navigating' });
    expect(e.current.alongM).toBeCloseTo(600, 0);
  });

  it('vitesse non mesurée par le téléphone : jamais utilisée pour avancer sans nouvelle position', () => {
    const e = new NavigationEngine(STRAIGHT);
    const fixes = traceAlong(STRAIGHT, { speedMps: 10, toM: 300 }).map((f) => ({ ...f, speedMps: null }));
    fixes.forEach((f) => e.update(f));
    expect(e.current.leadMps).toBe(0);
    expect(e.tick((fixes.at(-1) as Fix).at + 5000).alongM).toBeCloseTo(300, 0);
  });

  it('flèche : alignée sur la nouvelle rue 2 s après un virage à angle droit', () => {
    const r = walk([90, 200], [180, 200]);
    const e = new NavigationEngine(r);
    traceAlong(r, { speedMps: 10, toM: 225 }).forEach((f) => e.update(f));
    expect(Math.abs(angleDiff(e.current.headingDeg, 180))).toBeLessThan(10);
  });
});

describe('stabilité', () => {
  const withTurn = (at: number): Route => {
    const r = walk([90, 1000]);
    const i = r.cum.findIndex((x) => x >= at - 0.01);
    const [first, end] = r.steps as [Route['steps'][number], Route['steps'][number]];
    const turn = {
      ...first,
      kind: 'turn' as const,
      at: r.coords[i] as LngLat,
      startIndex: i,
      startAlongM: r.cum[i] as number,
    };
    return { ...r, steps: [first, turn, end] };
  };
  const fix = (m: number, t: number, speedMps: number): Fix => ({
    ...(traceAlong(STRAIGHT, { speedMps, fromM: m, toM: m, accuracyM: 8 })[0] as Fix),
    at: t * 1000,
  });

  it('virage passé : la consigne ne revient pas pour quelques mètres d’imprécision', () => {
    const e = new NavigationEngine(withTurn(500));
    for (let i = 0; i <= 51; i++) e.update(fix(i * 10, i, 10));
    expect(e.current.nextStep).toBe(2);
    for (let i = 0; i < 10; i++) expect(e.update(fix(495, 52 + i, 0)).nextStep).toBe(2);
  });

  it('silence du GPS avant un virage : la consigne reste celle du virage', () => {
    const e = new NavigationEngine(withTurn(500));
    for (let i = 0; i <= 47; i++) e.update(fix(i * 10, i, 10));
    expect(e.tick(47_000 + 9000)).toMatchObject({ nextStep: 1 });
  });

  it('arrêté : une dérive du GPS de 8 m déplace à peine l’avancement', () => {
    const e = new NavigationEngine(STRAIGHT);
    for (let i = 0; i <= 30; i++) e.update(fix(i * 10, i, 10));
    for (let i = 0; i < 20; i++) e.update(fix(300, 31 + i, 0));
    const before = e.current.alongM;
    for (let i = 0; i < 20; i++) e.update(fix(308, 51 + i, 0));
    expect(Math.abs(e.current.alongM - before)).toBeLessThan(4);
  });

  it('voiture arrêtée à côté de la pharmacie, trajet loin d’être fini : pas « arrivé »', () => {
    const e = new NavigationEngine(BACK, { dest: offsetPoint(O, 90, 100) });
    const at = traceAlong(BACK, { speedMps: 10, toM: 100 });
    at.forEach((f) => e.update(f));
    const f = at.at(-1) as Fix;
    for (let i = 1; i < 30; i++) e.update({ ...f, at: f.at + i * 1000, speedMps: 0 });
    expect(e.current.phase).toBe('navigating');
  });
});

describe('manœuvres placées sur le bon passage', () => {
  it('itinéraire qui repasse au même carrefour : chaque virage à sa distance réelle', () => {
    const c = offsetPoint(O, 90, 200);
    const n = offsetPoint(c, 0, 100);
    const w = offsetPoint(n, 270, 100);
    const pts = [O, c, n, w, c, offsetPoint(c, 180, 300)];
    const cum = cumulative(pts);
    const step = (i: number, d: number, type = 'turn') => ({
      distance: d,
      duration: d,
      maneuver: { type, location: pts[i] },
    });
    const lens = cum.slice(1).map((x, i) => x - (cum[i] as number));
    const steps = [0, 1, 2, 3, 4].map((i) => step(i, lens[i] as number, i ? 'turn' : 'depart'));
    const [r] = parseOsrmRoutes(
      {
        code: 'Ok',
        routes: [
          {
            distance: 1,
            duration: 1,
            geometry: { coordinates: pts },
            legs: [{ steps: [...steps, step(5, 0, 'arrive')] }],
          },
        ],
      },
      'car',
    );
    expect(r?.steps.map((s) => s.startIndex)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(r?.distanceM).toBeCloseTo(cum.at(-1) as number, 6);
  });
});

describe('repère affiché', () => {
  it('sans retard à vitesse constante, et sans couper les virages', () => {
    const r = walk([90, 200], [180, 200]);
    const s = new SmoothPose();
    const v = 14;
    for (let i = 0; i <= 25; i++) {
      const along = i * v;
      const p = pointAlong(r, along);
      s.set({ lon: p[0], lat: p[1], bearing: 0, path: { line: r, along, speedMps: v } }, i * 1000);
      for (const ms of [250, 500, 900]) {
        if (i < 5) continue;
        const shown = s.at(i * 1000 + ms);
        expect(distM([shown.lon, shown.lat], pointAlong(r, along + (v * ms) / 1000))).toBeLessThan(0.5);
      }
    }
  });
  it('arrêt : le repère revient à la position réelle', () => {
    const s = new SmoothPose();
    const set = (along: number, speedMps: number, t: number): void => {
      const p = pointAlong(STRAIGHT, along);
      s.set({ lon: p[0], lat: p[1], bearing: 90, path: { line: STRAIGHT, along, speedMps } }, t);
    };
    set(100, 10, 0);
    set(110, 10, 1000);
    set(110, 0, 2000);
    expect(s.progress(2100) as number).toBeGreaterThan(100);
    expect(Math.abs((s.progress(6500) as number) - 110)).toBeLessThan(0.5);
  });
});

describe('boussole', () => {
  it.each([0, 30, 60, 85, 100])('téléphone incliné de %i° : même cap', (beta) => {
    expect(headingFrom(270, beta, 0)).toBeCloseTo(90, 6);
    expect((headingFrom(0, beta, 0) as number) % 360).toBeCloseTo(0, 6);
  });
});
