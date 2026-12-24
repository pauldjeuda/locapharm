/** Garde l'écran allumé pendant le guidage, si le téléphone le permet. */
export class ScreenWake {
  private lock: WakeLockSentinel | undefined;
  private wanted = false;

  constructor() {
    // Le système lâche le verrou quand l'application passe en arrière-plan : on le reprend au retour.
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && this.wanted) void this.hold();
    });
  }

  async hold(): Promise<void> {
    this.wanted = true;
    try {
      if (!('wakeLock' in navigator) || this.lock) return;
      const lock = await navigator.wakeLock.request('screen');
      // Guidage terminé pendant la demande : on rend le verrou aussitôt.
      if (!this.wanted) return void (await lock.release());
      this.lock = lock;
      lock.addEventListener('release', () => (this.lock = undefined));
    } catch {
      /* l'écran peut s'éteindre : le guidage continue tant que l'application est visible */
    }
  }

  release(): void {
    this.wanted = false;
    void this.lock?.release().catch(() => undefined);
    this.lock = undefined;
  }
}
