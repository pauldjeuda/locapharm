import type { AppError } from '../errors/app-error';

export type PermissionLevel = 'unknown' | 'precise' | 'approximate' | 'denied' | 'gps_off';

export interface GeoPosition {
  lat: number;
  lon: number;
  accuracyM: number;
  at: number;
  /** Cap GPS en degrés (0 = nord), si le récepteur le fournit. */
  headingDeg?: number | null;
  /** Vitesse en m/s, si fournie. */
  speedMps?: number | null;
}

/** Accès à la localisation (plugin Capacitor sur appareil, navigator.geolocation sur le web). */
export abstract class LocationPort {
  abstract check(): Promise<PermissionLevel>;
  /** `precise` faux : position approximative seulement (Android 12 et plus) ; iOS laisse ce choix à l'utilisateur. */
  abstract request(precise: boolean): Promise<PermissionLevel>;
  /** `precise` vrai sans l'autorisation correspondante ferait apparaître la demande d'Android : seulement si elle est acquise. */
  abstract current(precise: boolean, timeoutMs?: number): Promise<GeoPosition>;
  /** Suivi continu ; renvoie la fonction d'arrêt. Les erreurs ponctuelles sont signalées sans interrompre le suivi. */
  abstract watch(
    onPosition: (p: GeoPosition) => void,
    onError: (e: AppError) => void,
    precise: boolean,
    intervalMs?: number,
  ): Promise<() => void>;
  /**
   * Suivi qui continue écran verrouillé, le temps d'un guidage. Le système affiche une notification permanente (Android) ou
   * une pastille (iOS) : jamais de suivi caché. null si la plateforme ne le permet pas.
   */
  abstract watchLocked(
    onPosition: (p: GeoPosition) => void,
    onError: (e: AppError) => void,
    notice: { title: string; message: string },
  ): Promise<(() => void) | null>;
}
