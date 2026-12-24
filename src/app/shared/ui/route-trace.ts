import type { GeoJSONSource, Map as MlMap } from 'maplibre-gl';
import { sliceRoute, turnArrow } from '../../core/nav/camera';
import { distM } from '../../core/nav/geom';
import type { LngLat, Route } from '../../core/nav/route';

const JOIN_M = 8;
import { lineCollection, turnCollection } from './route-map-layers';

const set = (map: MlMap, id: string, d: GeoJSON.FeatureCollection): void => {
  (map.getSource(id) as GeoJSONSource | undefined)?.setData(d);
};

/** Dessin des itinéraires : alternatives, apparition progressive en aperçu, progression en guidage. */
export class RouteTrace {
  private drawn = '';
  private anim = 0;

  /** Après un changement de style, tout est à redessiner. */
  reset(): void {
    this.drawn = '';
  }

  stop(): void {
    cancelAnimationFrame(this.anim);
  }

  routes(map: MlMap, r: Route | null, alts: readonly Route[], guidance: boolean, eco: boolean): void {
    const others = alts.length > 1 ? alts.filter((a) => a.id !== r?.id) : [];
    set(map, 'alts', {
      type: 'FeatureCollection',
      features: others.flatMap((a) =>
        lineCollection(a.coords).features.map((f) => ({ ...f, properties: { id: a.id } })),
      ),
    });
    const key = r ? `${r.id}:${r.coords.length}:${r.distanceM}` : '';
    // En guidage, le tracé est dessiné par `progress`.
    if (guidance || key === this.drawn) return;
    this.drawn = key;
    this.stop();
    if (!r) {
      set(map, 'route', lineCollection([]));
      return;
    }
    if (eco || r.coords.length < 3 || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      set(map, 'route', lineCollection(r.coords));
      return;
    }
    const t0 = performance.now();
    const step = (now: number): void => {
      const t = Math.min(1, (now - t0) / 400);
      set(map, 'route', lineCollection(r.coords.slice(0, Math.max(2, Math.ceil(r.coords.length * t)))));
      if (t < 1) this.anim = requestAnimationFrame(step);
    };
    this.anim = requestAnimationFrame(step);
  }

  /** Pointillés entre la position et le tracé ; rien si l'on y est déjà. */
  join(map: MlMap, from: LngLat | null, to: LngLat): void {
    set(map, 'join', lineCollection(from && distM(from, to) > JOIN_M ? [from, to] : []));
  }

  /** Partie parcourue grisée, partie restante en couleur, et flèche du prochain virage. */
  progress(map: MlMap, r: Route, along: number, turnAt: number | null): void {
    set(map, 'done', lineCollection(sliceRoute(r, 0, along)));
    set(map, 'route', lineCollection(sliceRoute(r, along, Infinity)));
    set(map, 'turn', turnCollection(turnAt === null ? [] : turnArrow(r, turnAt)));
  }
}

/** Identifiant de l'alternative touchée ; null si l'appui vise l'itinéraire actif ou rien. */
export function altAt(map: MlMap, at: { x: number; y: number }): string | null {
  if (!map.getLayer('alts-casing')) return null;
  const box: [[number, number], [number, number]] = [
    [at.x - 12, at.y - 12],
    [at.x + 12, at.y + 12],
  ];
  if (map.queryRenderedFeatures(box, { layers: ['route-casing'] }).length > 0) return null;
  const id: unknown = map.queryRenderedFeatures(box, { layers: ['alts-casing'] })[0]?.properties?.['id'];
  return typeof id === 'string' ? id : null;
}
