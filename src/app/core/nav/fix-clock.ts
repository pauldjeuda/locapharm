/** Horloge des positions (GPS), avancée entre deux réceptions : celle du téléphone peut être décalée. */
export class FixClock {
  private fixAt = 0;
  private receivedAt = 0;
  private timer: ReturnType<typeof setInterval> | undefined;

  constructor(private readonly now: () => number) {}

  fix(at: number): void {
    this.fixAt = at;
    this.receivedAt = this.now();
  }

  /** Appelle `tick` chaque seconde, avec l'heure dans l'horloge des positions. */
  start(tick: (at: number) => void): void {
    this.stop();
    this.timer = setInterval(() => {
      if (this.fixAt) tick(this.fixAt + (this.now() - this.receivedAt));
    }, 1000);
  }

  stop(): void {
    clearInterval(this.timer);
    this.timer = undefined;
  }
}
