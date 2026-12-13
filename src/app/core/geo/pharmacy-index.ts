import KDBush from 'kdbush';
import { around } from 'geokdbush';
import type { Pharmacy } from '../models/types';
import { haversineM } from './geo';

export interface Located<T> {
  item: T;
  distanceM: number;
}

/** Index spatial immuable : les N plus proches dans un rayon, avec filtre paresseux. */
export class PharmacyIndex {
  private readonly index: KDBush;

  constructor(readonly items: readonly Pharmacy[]) {
    this.index = new KDBush(items.length);
    for (const p of items) this.index.add(p.lon, p.lat);
    this.index.finish();
  }

  around(
    lat: number,
    lon: number,
    maxResults: number,
    radiusKm: number,
    predicate?: (p: Pharmacy) => boolean,
  ): Located<Pharmacy>[] {
    if (this.items.length === 0) return [];
    const ids = around(
      this.index,
      lon,
      lat,
      maxResults,
      radiusKm,
      predicate ? (i: number) => predicate(this.items[i] as Pharmacy) : undefined,
    );
    return ids.map((i: number) => {
      const p = this.items[i] as Pharmacy;
      return { item: p, distanceM: haversineM(lat, lon, p.lat, p.lon) };
    });
  }
}
