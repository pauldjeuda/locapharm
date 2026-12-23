import { Injectable } from '@angular/core';
import { Geolocation, type Position } from '@capacitor/geolocation';
import { AppError } from '../errors/app-error';
import { LocationPort, type GeoPosition, type PermissionLevel } from './location.port';

function toPosition(p: Position): GeoPosition {
  return {
    lat: p.coords.latitude,
    lon: p.coords.longitude,
    accuracyM: p.coords.accuracy,
    at: p.timestamp,
    headingDeg: p.coords.heading ?? null,
    speedMps: p.coords.speed ?? null,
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
export const watchOptions = (intervalMs: number) => ({
  enableHighAccuracy: true,
  timeout: 15_000,
  maximumAge: 0,
  interval: intervalMs,
  minimumUpdateInterval: intervalMs,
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

  async request(): Promise<PermissionLevel> {
    try {
      return this.level(await Geolocation.requestPermissions());
    } catch {
      return 'denied';
    }
  }

  async current(timeoutMs = 10_000): Promise<GeoPosition> {
    try {
      const p = await Geolocation.getCurrentPosition({
        enableHighAccuracy: true,
        timeout: timeoutMs,
        maximumAge: 30_000,
      });
      return toPosition(p);
    } catch (e) {
      throw toError(e);
    }
  }

  async watch(
    onPosition: (p: GeoPosition) => void,
    onError: (e: AppError) => void,
    intervalMs = 5000,
  ): Promise<() => void> {
    const id = await Geolocation.watchPosition(watchOptions(intervalMs), (p, err) => {
      if (err || !p) onError(toError(err));
      else onPosition(toPosition(p));
    });
    return () => void Geolocation.clearWatch({ id });
  }
}
