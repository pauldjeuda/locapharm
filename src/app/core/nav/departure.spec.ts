import { describe, expect, it } from 'vitest';
import fr from '../../../i18n/fr.json';
import { NavigationEngine, type Fix } from './engine';
import { angleDiff, distM, offsetPoint, pointAlong } from './geom';
import { sayStreet } from './street-name';
import { spokenInstruction, startInstruction } from './speech';
import { cumulative, type LngLat, type Route } from './route';
import { SmoothPose } from './smooth-pose';

const O: LngLat = [9.7, 4.05];
/** 230 m vers l'est, puis 200 m vers le nord. */
const C = offsetPoint(O, 90, 230);
const coords = [
  ...Array.from({ length: 23 }, (_, i) => offsetPoint(O, 90, i * 10)),
  ...Array.from({ length: 21 }, (_, i) => offsetPoint(C, 0, i * 10)),
];
const cum = cumulative(coords);
const step = (kind: 'depart' | 'turn' | 'arrive', i: number, name: string) => ({
  kind,
  side: 'left' as const,
  name,
  distanceM: 0,
  durationS: 0,
  at: coords[i] as LngLat,
  startIndex: i,
  startAlongM: cum[i] as number,
});
const route: Route = {
  id: 'd',
  mode: 'foot',
  coords,
  cum,
  distanceM: cum.at(-1) as number,
  durationS: 300,
  steps: [step('depart', 0, 'Rue Test'), step('turn', 23, 'Avenue Fin'), step('arrive', 43, '')],
  via: '',
  estimated: false,
};
const fix = (p: LngLat, s: number, speedMps = 0, accuracyM = 8): Fix => ({
  lon: p[0],
  lat: p[1],
  accuracyM,
  at: s * 1000,
  speedMps,
  headingDeg: speedMps > 1.5 ? 90 : null,
});
const tr = (key: string, params: Record<string, string | number> = {}): string => {
  const raw = key.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown>)[k], fr) as string;
  return raw.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, k: string) => String(params[k]));
};
const say = (gap: number, at = 230): string => startInstruction(route, 1, at, gap, { units: 'km', lang: 'fr' }, tr);

describe('position au départ', () => {
  it('dans une cour à 45 m de la rue : position réelle affichée, aucun « hors itinéraire » en 60 s', () => {
    const e = new NavigationEngine(route);
    const yard = offsetPoint(O, 180, 45);
    for (let i = 0; i < 60; i++) {
      const s = e.update(fix(offsetPoint(yard, i * 40, 3), i));
      expect(s.phase).toBe('navigating');
      expect(s.onStreet).toBe(false);
      expect(distM(s.shown, yard)).toBeLessThan(4);
    }
  });
  it('à 15 m du tracé : pas aimanté sur la rue tant que l’on ne marche pas dessus', () => {
    const e = new NavigationEngine(route);
    const p = offsetPoint(O, 180, 15);
    const s = e.update(fix(p, 0));
    expect(distM(s.shown, p)).toBeLessThan(0.1);
  });
  it('rejoint la rue à pied : la flèche s’y accroche, puis avance dessus', () => {
    const e = new NavigationEngine(route);
    for (let i = 0; i <= 30; i++) e.update(fix(offsetPoint(O, 180, 42 - i * 1.4), i, 1.4));
    expect(e.current.joined).toBe(true);
    for (let i = 1; i <= 30; i++) e.update(fix(pointAlong(route, i * 1.4), 30 + i, 1.4));
    expect(e.current.onStreet).toBe(true);
    expect(e.current.alongM).toBeGreaterThan(35);
  });
  it('part dans la mauvaise direction dès le départ : signalé', () => {
    const e = new NavigationEngine(route);
    let first = -1;
    for (let i = 0; i <= 90 && first < 0; i++)
      if (e.update({ ...fix(offsetPoint(O, 180, 45 + i * 1.4), i, 1.4) }).phase === 'offRoute') first = i;
    expect(first).toBeGreaterThan(0);
  });
});

describe('première consigne', () => {
  it('sur la rue : la rue à suivre, puis le premier virage', () =>
    expect(say(0)).toBe("Prenez la rue Test. Dans 230 mètres, tournez à gauche sur l'avenue Fin."));
  it('en retrait : dit d’abord de rejoindre la rue', () =>
    expect(say(45)).toBe(
      "Rejoignez d'abord la rue Test, à 50 mètres. Dans 230 mètres, tournez à gauche sur l'avenue Fin.",
    ));
  it('départ à 55 m du virage : pas de seconde annonce qui couperait la première', () => {
    const e = new NavigationEngine(route);
    e.update(fix(pointAlong(route, 175), 0, 1.4));
    e.said(e.current.distToNextM);
    const said: number[] = [];
    for (let i = 1; i <= 45; i++) {
      const s = e.update(fix(pointAlong(route, 175 + i * 1.2), i, 1.2));
      if (s.announce && s.nextStep === 1) said.push(s.distToNextM);
    }
    // Il ne reste que le rappel au virage.
    expect(said).toHaveLength(1);
    expect(said[0]).toBeLessThanOrEqual(15);
  });
});

describe('phrases du guidage', () => {
  const near: Route = {
    ...route,
    mode: 'car',
    steps: [
      step('depart', 0, ''),
      step('turn', 23, 'Rue Joss'),
      { ...step('turn', 28, ''), side: 'right' as never },
      { ...step('turn', 40, 'Bd de la Liberté'), kind: 'roundabout', exit: 2 },
      step('arrive', 43, ''),
    ],
  };
  const at = (i: number, m: number, tier: 'far' | 'mid' | 'now' | 'cruise'): string =>
    spokenInstruction(near, i, m, tier, { units: 'km', lang: 'fr' }, tr);
  it.each([
    [1, 400, 'far', 'Dans 400 mètres, vous tournerez à gauche dans la rue Joss.'],
    [1, 148, 'mid', 'Dans 150 mètres, tournez à gauche dans la rue Joss, puis tout de suite à droite.'],
    [1, 60, 'now', 'Tournez à gauche dans la rue Joss, puis tout de suite à droite.'],
    [3, 150, 'mid', 'Dans 150 mètres, au rond-point, prenez la deuxième sortie sur le boulevard de la Liberté.'],
    [4, 150, 'mid', 'Vous arrivez dans 150 mètres.'],
    [4, 40, 'now', 'Vous y êtes presque.'],
    [4, 1240, 'cruise', 'Très bien. Continuez comme ça pendant 1,2 kilomètre.'],
  ] as const)('manœuvre %i à %i m (%s)', (i, m, tier, text) => expect(at(i, m, tier)).toBe(text));
  it.each([
    ['Avenue Kennedy', "sur l'avenue Kennedy"],
    ['Av. Dr Jamot', "sur l'avenue Docteur Jamot"],
    ['Rue St Paul', 'dans la rue Saint Paul'],
    ['Rte de Kribi', 'sur la route de Kribi'],
    ['Nouvelle Route Bastos', 'sur Nouvelle Route Bastos'],
    ['N3', 'sur N3'],
  ])('%s', (raw, said) => expect(sayStreet(raw, 'fr').into).toBe(said));
});

describe('mouvement du repère', () => {
  /** Positions irrégulières (0,8 à 1,2 s) et bruitées comme en sortie du moteur : ± 0,7 m à pied, ± 2 m en voiture. */
  function run(v: number): { accel: number; stopped: number; spin: number } {
    const p = new SmoothPose();
    let next = 0;
    let k = 0;
    let prev: LngLat | null = null;
    let vel = v;
    let bearing = 90;
    let accel = 0;
    let stopped = 0;
    let spin = 0;
    for (let f = 0; f < 60 * Math.min(40, 400 / v); f++) {
      const t = (f * 1000) / 60;
      if (t >= next) {
        const along = Math.max(0, (v * t) / 1000 + Math.sin(k * 2.1) * (v < 2 ? 0.7 : 2));
        const [lon, lat] = pointAlong(route, along);
        p.set({ lon, lat, bearing: along < 230 ? 90 : 0, path: { line: route, along, speedMps: v, aligned: true } }, t);
        next = t + 1000 + Math.sin(k * 5.3) * 200;
        k++;
      }
      const o = p.at(t);
      const at: LngLat = [o.lon, o.lat];
      if (prev && t > 3000) {
        const now = distM(prev, at) * 60;
        accel = Math.max(accel, Math.abs(now - vel) * 60);
        if (now < v * 0.1) stopped++;
        spin = Math.max(spin, Math.abs(angleDiff(bearing, o.bearing)) * 60);
        vel = now;
      } else if (prev) vel = distM(prev, at) * 60;
      prev = at;
      bearing = o.bearing;
    }
    return { accel, stopped, spin };
  }
  it('à pied : jamais arrêté net, jamais d’à-coup', () => {
    const r = run(1.4);
    expect(r.accel).toBeLessThan(10);
    expect(r.stopped).toBeLessThan(60);
  });
  it('en voiture : ne s’arrête jamais entre deux positions, tourne en douceur', () => {
    const r = run(12);
    expect(r.stopped).toBe(0);
    expect(r.spin).toBeLessThan(110);
  });
  it('sort du tracé puis le rejoint : aucun saut', () => {
    const p = new SmoothPose();
    let prev: LngLat | null = null;
    for (let f = 0; f < 600; f++) {
      const t = (f * 1000) / 60;
      if (f % 60 === 0) {
        const along = f / 6;
        const on = f < 180 || f >= 360;
        const q = on ? pointAlong(route, along) : offsetPoint(pointAlong(route, along), 180, 25);
        p.set({ lon: q[0], lat: q[1], bearing: 90, path: on ? { line: route, along, speedMps: 10 } : undefined }, t);
      }
      const o = p.at(t);
      const at: LngLat = [o.lon, o.lat];
      if (prev) expect(distM(prev, at)).toBeLessThan(1.2);
      prev = at;
    }
  });
});
