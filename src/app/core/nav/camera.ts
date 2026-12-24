import { pointAlong } from './geom';
import type { LngLat, Route } from './route';

type Line = Pick<Route, 'coords' | 'cum'>;

/** Portion du tracé entre deux distances parcourues ; vide si elle est nulle. */
export function sliceRoute(line: Line, fromM: number, toM: number): LngLat[] {
  const total = line.cum[line.cum.length - 1] ?? 0;
  const a = Math.max(0, fromM);
  const b = Math.min(total, toM);
  if (line.coords.length < 2 || b <= a) return [];
  const inside = line.coords.filter((_, i) => (line.cum[i] as number) > a && (line.cum[i] as number) < b);
  return [pointAlong(line, a), ...inside, pointAlong(line, b)];
}

const ZOOMS: readonly [speedMps: number, zoom: number][] = [
  [0, 17.4],
  [2, 17.2],
  [6, 16.7],
  [14, 15.9],
  [25, 15.3],
];

/** Zoom du suivi : plus large quand on roule vite, rapproché près d'une manœuvre. Continu : la carte ne « respire » pas. */
export function followZoom(speedMps: number, toTurnM: number | null = null): number {
  let base = ZOOMS[ZOOMS.length - 1]?.[1] ?? 16;
  for (let i = 1; i < ZOOMS.length; i++) {
    const [v0, z0] = ZOOMS[i - 1] as [number, number];
    const [v1, z1] = ZOOMS[i] as [number, number];
    if (speedMps <= v1) {
      base = z0 + ((z1 - z0) * Math.max(0, speedMps - v0)) / (v1 - v0);
      break;
    }
  }
  const near = toTurnM === null ? 0 : Math.min(1, Math.max(0, (180 - toTurnM) / 100));
  return base + (17.6 - base) * near;
}

/** Flèche de la prochaine manœuvre dessinée sur la carte : quelques mètres avant et après le virage. */
export function turnArrow(route: Line, along: number, beforeM = 22, afterM = 26): LngLat[] {
  const total = route.cum[route.cum.length - 1] ?? 0;
  return along <= 1 || along >= total - 1 ? [] : sliceRoute(route, along - beforeM, along + afterM);
}
