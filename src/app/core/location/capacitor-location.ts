import { Injectable } from '@angular/core';
import type {
  BackgroundGeolocationPlugin,
  Location as LockedLocation,
} from '@capacitor-community/background-geolocation';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { Geolocation, type Position } from '@capacitor/geolocation';
import { AppError } from '../errors/app-error';
import { LocationPort, type GeoPosition, type PermissionLevel } from './location.port';

const BackgroundGeolocation = registerPlugin<BackgroundGeolocationPlugin>('BackgroundGeolocation');
const UNKNOWN_ACCURACY_M = 50;
const valid = (v: number | null | undefined): number | null =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null;

/**
 * `heading` contient désormais la boussole du téléphone quand elle existe : couché sur un siège, il indiquerait une fausse
 * direction de déplacement. La direction du déplacement est `course`. iOS signale une valeur inconnue par un nombre négatif.
 */
export function toPosition(p: Position): GeoPosition {
  const c = p.coords;
  return {
    lat: c.latitude,
    lon: c.longitude,
    // 0 ou absente : le récepteur ne sait pas. Ne pas la prendre pour une précision parfaite.
    accuracyM: c.accuracy > 0 ? c.accuracy : UNKNOWN_ACCURACY_M,
    at: p.timestamp,
    headingDeg: valid(c.course === undefined ? c.heading : c.course),
    speedMps: valid(c.speed),
  };
}

export function fromLocked(l: LockedLocation): GeoPosition {
  return {
    lat: l.latitude,
    lon: l.longitude,
    accuracyM: l.accuracy > 0 ? l.accuracy : UNKNOWN_ACCURACY_M,
    at: l.time ?? Date.now(),
    headingDeg: valid(l.bearing),
    speedMps: valid(l.speed),
  };
}

function toError(e: unknown): AppError {
  const msg =
    e instanceof Error
      ? e.message.toLowerCase()
      : String((e as { message?: string } | undefined)?.message ?? '').toLowerCase();
  if (msg.includes('denied')) return new AppError('PERMISSION');
  if (msg.includes('disabled') || msg.includes('unavailable') || msg.includes('location services'))
    return new AppError('GPS_OFF');
  return new AppError('TIMEOUT');
}

/**
 * Android : sans `interval`, le plugin reprend `timeout`, soit une position toutes les 15 s seulement. Le guidage devenait
 * saccadé et l'arrivée (deux positions près de la pharmacie) n'était pas détectée. L'intervalle est donc explicite.
 */
export const watchOptions = (intervalMs: number, precise = true) => ({
  enableHighAccuracy: precise,
  timeout: 15_000,
  maximumAge: 0,
  interval: intervalMs,
  // Moitié de l'intervalle : à égalité, une position en avance de quelques millisecondes serait jetée (une sur deux perdue).
  minimumUpdateInterval: Math.round(intervalMs / 2),
});

@Injectable({ providedIn: 'root' })
export class CapacitorLocation extends LocationPort {
  private level(p: { location: string; coarseLocation: string }): PermissionLevel {
    if (p.location === 'granted') return 'precise';
    if (p.coarseLocation === 'granted') return 'approximate';
    return p.location === 'prompt' || p.location === 'prompt-with-rationale' ? 'unknown' : 'denied';
  }

  async check(): Promise<PermissionLevel> {
    try {
      return this.level(await Geolocation.checkPermissions());
    } catch {
      return 'unknown';
    }
  }

  async request(precise: boolean): Promise<PermissionLevel> {
    // Le navigateur demande lui-même, au premier relevé.
    if (!Capacitor.isNativePlatform()) return this.check();
    try {
      return this.level(
        await Geolocation.requestPermissions({ permissions: [precise ? 'location' : 'coarseLocation'] }),
      );
    } catch (e) {
      return toError(e).code === 'GPS_OFF' ? 'gps_off' : 'denied';
    }
  }

  async current(precise: boolean, timeoutMs = 10_000): Promise<GeoPosition> {
    try {
      const p = await Geolocation.getCurrentPosition({
        enableHighAccuracy: precise,
        timeout: timeoutMs,
        // 30 s auparavant : en voiture, la position pouvait dater de 400 m.
        maximumAge: 5000,
      });
      return toPosition(p);
    } catch (e) {
      throw toError(e);
    }
  }

  async watch(
    onPosition: (p: GeoPosition) => void,
    onError: (e: AppError) => void,
    precise: boolean,
    intervalMs = 5000,
  ): Promise<() => void> {
    const id = await Geolocation.watchPosition(watchOptions(intervalMs, precise), (p, err) => {
      if (err || !p) onError(toError(err));
      else onPosition(toPosition(p));
    });
    return () => void Geolocation.clearWatch({ id });
  }

  async watchLocked(
    onPosition: (p: GeoPosition) => void,
    onError: (e: AppError) => void,
    notice: { title: string; message: string },
  ): Promise<(() => void) | null> {
    if (!Capacitor.isNativePlatform()) return null;
    const id = await BackgroundGeolocation.addWatcher(
      { backgroundTitle: notice.title, backgroundMessage: notice.message, requestPermissions: false, stale: false },
      (l, err) => {
        if (err || !l) onError(toError(err));
        else onPosition(fromLocked(l));
      },
    );
    return () => void BackgroundGeolocation.removeWatcher({ id });
  }
}
