import { Injectable } from '@angular/core';
import { Geolocation } from '@capacitor/geolocation';
import { AppError } from '../errors/app-error';
import { LocationPort, type GeoPosition, type PermissionLevel } from './location.port';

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
      return { lat: p.coords.latitude, lon: p.coords.longitude, accuracyM: p.coords.accuracy, at: p.timestamp };
    } catch (e) {
      const msg = e instanceof Error ? e.message.toLowerCase() : '';
      if (msg.includes('denied')) throw new AppError('PERMISSION');
      if (msg.includes('disabled') || msg.includes('unavailable') || msg.includes('location services'))
        throw new AppError('GPS_OFF');
      throw new AppError('TIMEOUT');
    }
  }
}
