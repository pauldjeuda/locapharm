export type PermissionLevel = 'unknown' | 'precise' | 'approximate' | 'denied' | 'gps_off';

export interface GeoPosition {
  lat: number;
  lon: number;
  accuracyM: number;
  at: number;
}

/** Accès à la localisation (plugin Capacitor sur appareil, navigator.geolocation sur le web). */
export abstract class LocationPort {
  abstract check(): Promise<PermissionLevel>;
  abstract request(): Promise<PermissionLevel>;
  abstract current(timeoutMs?: number): Promise<GeoPosition>;
}
