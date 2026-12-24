import type { LocationService } from '../location/location.service';

const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

/** Attend une position utilisable comme départ, sans bloquer l'écran plus de quelques secondes. */
export async function settlePosition(loc: LocationService): Promise<void> {
  if (!loc.position()) {
    await loc.locate();
    for (let i = 0; i < 16 && !loc.position(); i++) await wait(500);
  } else if (!loc.fresh(5000, 30)) {
    // Position ancienne ou floue : 3 s au plus pour en obtenir une bonne, sinon l'itinéraire part du mauvais endroit.
    await Promise.race([loc.locate(), wait(3000)]);
  }
  // Position grossière (antenne-relais) : laisser 4 s au GPS, sinon l'itinéraire partirait du mauvais quartier.
  for (let i = 0; i < 8 && (loc.imprecision() ?? 0) > 0; i++) await wait(500);
}
