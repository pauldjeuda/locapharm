const MIN_GAP_MS = 10_000;
const MAX_FAILURES = 3;
/** Au cap (réseau perdu) : nouvel essai plus espacé, le guidage par les rues reprend dès que le réseau revient. */
const HEADING_RETRY_MS = 30_000;

/** Espace les recalculs, et dit quand renoncer au guidage par les rues. */
export class RerouteBudget {
  failures = 0;
  private last = 0;

  take(headingOnly: boolean): boolean {
    if (Date.now() - this.last < (headingOnly ? HEADING_RETRY_MS : MIN_GAP_MS)) return false;
    this.spend();
    return true;
  }

  spend(): void {
    this.last = Date.now();
  }

  succeeded(): void {
    this.failures = 0;
  }

  /** Vrai après trop d'échecs de suite. */
  failed(): boolean {
    return ++this.failures >= MAX_FAILURES;
  }
}
