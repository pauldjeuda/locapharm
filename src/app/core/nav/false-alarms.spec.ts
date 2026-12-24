import { describe, expect, it } from 'vitest';
import { NavigationEngine, type Fix, type NavState } from './engine';
import { distM, offsetPoint, pointAlong } from './geom';
import { maneuverInstruction } from './instructions';
import { cumulative, parseOsrmRoutes, type LngLat, type Route, type TravelMode } from './route';
import { prng } from './simulator';

/** 400 m vers l'est, virage à droite, 400 m vers le sud. */
function corner(mode: TravelMode): Route {
  const o: LngLat = [9.7, 4.05];
  const c = offsetPoint(o, 90, 400);
  const coords = [
    ...Array.from({ length: 20 }, (_, i) => offsetPoint(o, 90, i * 20)),
    ...Array.from({ length: 21 }, (_, i) => offsetPoint(c, 180, i * 20)),
  ];
  const cum = cumulative(coords);
  const step = (kind: 'depart' | 'turn' | 'arrive', i: number) => ({
    kind,
    side: 'right' as const,
    name: '',
    distanceM: 0,
    durationS: 0,
    at: coords[i] as LngLat,
    startIndex: i,
    startAlongM: cum[i] as number,
  });
  const total = cum.at(-1) as number;
  return {
    id: 'c',
    mode,
    coords,
    cum,
    distanceM: total,
    durationS: total / 8,
    steps: [step('depart', 0), step('turn', 20), step('arrive', 40)],
    via: '',
    estimated: false,
  };
}
const SPEED: Record<TravelMode, number> = { foot: 1.4, moto: 9, car: 12 };
const MODES: TravelMode[] = ['foot', 'moto', 'car'];

/** Rejoue un trajet ; `wrong` : continue tout droit au virage ; `bounce` : rebond du signal entre deux instants (m parcourus). */
function drive(
  mode: TravelMode,
  o: { wrong?: boolean; bounce?: [number, number, number]; seed?: number; toM?: number },
) {
  const r = corner(mode);
  const e = new NavigationEngine(r);
  const v = SPEED[mode];
  const rnd = prng(o.seed ?? 1);
  const at = r.cum[20] as number;
  const out: { m: number; s: NavState; truth: LngLat; shownErr: number }[] = [];
  for (let i = 0; i * v <= (o.toM ?? 700); i++) {
    const m = i * v;
    const off = !!o.wrong && m > at;
    const truth = off ? offsetPoint(r.coords[20] as LngLat, 90, m - at) : pointAlong(r, m);
    let p = offsetPoint(truth, rnd() * 360, rnd() * 4);
    const hit = o.bounce && i >= o.bounce[0] && i < o.bounce[1];
    if (hit) p = offsetPoint(p, 20, o.bounce?.[2] ?? 0);
    const fix: Fix = {
      lon: p[0],
      lat: p[1],
      accuracyM: hit ? 14 : 6,
      at: i * 1000,
      speedMps: v,
      headingDeg: off || m < at ? 90 : 180,
    };
    const s = e.update(fix);
    out.push({ m, s, truth, shownErr: distM(s.shown, truth) });
  }
  return { out, at };
}

describe('fausses alertes', () => {
  it.each(MODES)(
    '%s : rebond du signal de 50 m pendant 10 s : ni recalcul, ni arrivée, ni saut de la flèche',
    (mode) => {
      for (let seed = 1; seed <= 20; seed++) {
        const { out } = drive(mode, { bounce: [15, 25, 50], seed });
        expect(out.some((x) => x.s.phase === 'offRoute')).toBe(false);
        expect(Math.max(...out.slice(10, 30).map((x) => x.shownErr))).toBeLessThan(15);
      }
    },
  );
  it('pendant le rebond : « GPS faible » est annoncé', () =>
    expect(drive('car', { bounce: [15, 25, 50] }).out[18]?.s.gpsWeak).toBe(true));
});

describe('dernière position douteuse puis silence du GPS', () => {
  it('à la destination : l’arrivée s’affiche quand même', () => {
    const r = corner('foot');
    const e = new NavigationEngine(r);
    const total = r.cum.at(-1) as number;
    let t = 0;
    const send = (m: number): NavState => {
      const p = pointAlong(r, m);
      return e.update({ lon: p[0], lat: p[1], accuracyM: 6, at: (t += 1000), speedMps: null, headingDeg: null });
    };
    for (let m = 700; m <= 740; m += 1.4) send(m);
    expect(send(total).phase).toBe('navigating');
    let s = e.current;
    for (let i = 1; i <= 10; i++) s = e.tick(t + i * 1000);
    expect(s.phase).toBe('arrived');
  });
});

describe('vraie erreur de rue', () => {
  it.each([
    ['foot', 45],
    ['moto', 50],
    ['car', 60],
  ] as const)('%s : recalcul en moins de %i m', (mode, limit) => {
    for (let seed = 1; seed <= 20; seed++) {
      const { out, at } = drive(mode, { wrong: true, seed });
      const first = out.find((x) => x.s.phase === 'offRoute');
      expect(first).toBeDefined();
      expect((first?.m ?? Infinity) - at).toBeLessThan(limit);
      expect((first?.m ?? 0) - at).toBeGreaterThan(0);
    }
  });
  it('la flèche quitte le tracé et montre la position réelle', () => {
    const { out, at } = drive('car', { wrong: true });
    for (const x of out.filter((y) => y.m > at + 25)) expect(x.shownErr).toBeLessThan(10);
  });
});

describe('consignes : aucun virage caché', () => {
  const kind = (type: string, modifier: string, exit?: number) => {
    const c = [
      [9.7, 4.05],
      [9.701, 4.05],
      [9.701, 4.051],
    ];
    const [r] = parseOsrmRoutes(
      {
        code: 'Ok',
        routes: [
          {
            geometry: { coordinates: c },
            legs: [
              {
                steps: [
                  { distance: 111, maneuver: { type: 'depart', location: c[0] } },
                  { distance: 111, maneuver: { type, modifier, exit, location: c[1] } },
                  { distance: 0, maneuver: { type: 'arrive', location: c[2] } },
                ],
              },
            ],
          },
        ],
      },
      'car',
    );
    return maneuverInstruction((r as Route).steps[1] as Route['steps'][number]).key;
  };
  it.each([
    ['continue', 'left', undefined, 'nav.s.left'],
    ['continue', 'uturn', undefined, 'nav.s.uturn'],
    ['new name', 'right', undefined, 'nav.s.right'],
    ['new name', 'straight', undefined, 'nav.m.continue'],
    ['continue', 'slight left', undefined, 'nav.m.continue'],
    ['roundabout turn', 'left', undefined, 'nav.s.left'],
    ['roundabout', 'right', 1, 'nav.m.roundaboutFirst'],
    ['roundabout', 'right', 3, 'nav.m.roundabout'],
    ['exit roundabout', 'right', 3, 'nav.m.roundaboutExit'],
    ['end of road', 'left', undefined, 'nav.s.left'],
  ])('%s + %s', (type, modifier, exit, key) => expect(kind(type, modifier, exit)).toBe(key));
});
