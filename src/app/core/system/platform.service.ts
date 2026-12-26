import { Injectable } from '@angular/core';
import { App } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { Clipboard } from '@capacitor/clipboard';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { Network } from '@capacitor/network';
import { Share } from '@capacitor/share';
import type { Pharmacy } from '../models/types';

/** Plugin natif Android (`AppSettingsPlugin.java`). */
const AppSettings = registerPlugin<{ open(): Promise<void> }>('AppSettings');

/** Seul point d'accès aux plugins natifs et aux ouvertures externes (jamais depuis un composant). */
@Injectable({ providedIn: 'root' })
export class PlatformService {
  readonly isNative = Capacitor.isNativePlatform();
  readonly platform = Capacitor.getPlatform();
  hapticsEnabled = true;

  async impact(light = true): Promise<void> {
    if (!this.hapticsEnabled || !this.isNative) return;
    try {
      await Haptics.impact({ style: light ? ImpactStyle.Light : ImpactStyle.Medium });
    } catch {
      /* absence de vibreur : sans conséquence */
    }
  }

  /** Composeur du téléphone : `tel:` n'exige aucune permission d'appel. */
  call(phone: string): void {
    window.location.href = `tel:${phone}`;
  }

  async copy(text: string): Promise<void> {
    if (this.isNative) await Clipboard.write({ string: text });
    else await navigator.clipboard?.writeText(text);
  }

  /** « Y aller » : application de cartes de l'utilisateur (PLAN § 5.4). */
  directionsUrl(p: Pick<Pharmacy, 'lat' | 'lon' | 'name'>, ios?: 'apple' | 'google'): string {
    const ll = `${p.lat},${p.lon}`;
    if (this.platform === 'android') return `geo:${ll}?q=${ll}(${encodeURIComponent(p.name)})`;
    if (this.platform === 'ios' && ios !== 'google')
      return `https://maps.apple.com/?daddr=${ll}&q=${encodeURIComponent(p.name)}`;
    return this.googleDirectionsUrl(p);
  }
  googleDirectionsUrl(p: Pick<Pharmacy, 'lat' | 'lon'>): string {
    return `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lon}`;
  }

  async openDirections(p: Pharmacy, ios?: 'apple' | 'google'): Promise<void> {
    const url = this.directionsUrl(p, ios);
    if (url.startsWith('geo:')) {
      // Repli si aucune application ne gère `geo:`.
      const fallback = setTimeout(() => void this.openUrl(this.googleDirectionsUrl(p)), 1200);
      window.addEventListener('pagehide', () => clearTimeout(fallback), { once: true });
      document.addEventListener('visibilitychange', () => clearTimeout(fallback), { once: true });
      window.location.href = url;
      return;
    }
    await this.openUrl(url);
  }

  async openUrl(url: string): Promise<void> {
    if (this.isNative && url.startsWith('https://')) await Browser.open({ url });
    else window.open(url, '_blank', 'noopener');
  }

  /** Ouvre la page de réglages de l'application ; faux si ce n'est pas possible (navigateur). */
  async openAppSettings(): Promise<boolean> {
    if (this.platform === 'android') {
      try {
        await AppSettings.open();
        return true;
      } catch {
        return false;
      }
    }
    if (this.platform !== 'ios') return false;
    window.location.href = 'app-settings:';
    return true;
  }

  mailto(to: string, subject: string, body: string): void {
    window.location.href = `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  }

  async share(p: Pharmacy, text: string): Promise<void> {
    const url = `https://www.openstreetmap.org/?mlat=${p.lat}&mlon=${p.lon}#map=18/${p.lat}/${p.lon}`;
    if (this.isNative || typeof navigator.share === 'function')
      // Partage annulé par l'utilisateur : le plugin le signale comme une erreur, ce n'en est pas une.
      await Share.share({ title: p.name, text, url }).catch(() => undefined);
    else await navigator.clipboard?.writeText(`${text}\n${url}`);
  }

  async online(): Promise<boolean> {
    try {
      return (await Network.getStatus()).connected;
    } catch {
      return navigator.onLine;
    }
  }

  onOnlineChange(cb: (online: boolean) => void): () => void {
    let remove: (() => void) | undefined;
    void Network.addListener('networkStatusChange', (s) => cb(s.connected)).then(
      (h) => (remove = () => void h.remove()),
    );
    return () => remove?.();
  }

  onResume(cb: () => void): () => void {
    let remove: (() => void) | undefined;
    void App.addListener('appStateChange', (s) => s.isActive && cb()).then((h) => (remove = () => void h.remove()));
    const vis = (): void => {
      if (document.visibilityState === 'visible') cb();
    };
    document.addEventListener('visibilitychange', vis);
    return () => {
      remove?.();
      document.removeEventListener('visibilitychange', vis);
    };
  }
}
