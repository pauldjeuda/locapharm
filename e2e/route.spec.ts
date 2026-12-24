import { expect, test } from '@playwright/test';

const coords = Array.from({ length: 21 }, (_, i) => [9.7 + i * 0.001, 4.05]);
const osrm = (speed: number) => ({
  code: 'Ok',
  routes: [
    {
      distance: 2220,
      duration: 2220 / speed,
      geometry: { type: 'LineString', coordinates: coords },
      legs: [
        {
          steps: [
            {
              distance: 1110,
              duration: 1110 / speed,
              name: 'Rue Test',
              maneuver: { type: 'depart', location: coords[0] },
            },
            {
              distance: 1110,
              duration: 1110 / speed,
              name: 'Avenue Fin',
              maneuver: { type: 'turn', modifier: 'left', location: coords[10] },
            },
            { distance: 0, duration: 0, name: '', maneuver: { type: 'arrive', location: coords[20] } },
          ],
        },
      ],
    },
  ],
});

test.use({ permissions: ['geolocation'], geolocation: { latitude: 4.05, longitude: 9.7 } });

test('« Y aller » ouvre l’aperçu interne, trace l’itinéraire et suit la position', async ({ page, context }) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      'lp.settings',
      JSON.stringify({
        lang: 'fr',
        onboardingDone: true,
        termsAcceptedAt: '2026-01-01T00:00:00Z',
        defaultCity: 'douala',
      }),
    );
    localStorage.setItem('lp.routeConsent', 'routing.openstreetmap.de');
  });
  await page.route(/tiles\.openfreemap\.org|github\.io/, (r) => r.abort());
  await page.route(/routing\.openstreetmap\.de\/routed-foot/, (r) => r.fulfill({ json: osrm(1.4) }));
  await page.route(/routing\.openstreetmap\.de\/routed-car/, (r) => r.fulfill({ json: osrm(8) }));
  await page.goto('/');
  await expect(page).toHaveURL(/tabs\/map/, { timeout: 15_000 });
  await page
    .getByRole('button', { name: /^Itinéraire vers/ })
    .first()
    .click({ timeout: 15_000 });
  await expect(page).toHaveURL(/\/route\/[^/]+/);
  const id = /route\/([^/?]+)/.exec(page.url())?.[1] ?? '';
  await expect(page).toHaveURL(new RegExp(`/route/${id}`));
  await expect(page.getByRole('button', { name: /Démarrer l'itinéraire/ })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText(/Arrivée estimée vers \d\d:\d\d/)).toBeVisible();
  await page.getByRole('button', { name: /Démarrer l'itinéraire/ }).click();
  await expect(page).toHaveURL(new RegExp(`/navigate/${id}`));
  const remaining = page.locator('[data-nav="remaining"]');
  await expect(remaining).toContainText('2');
  const before = await remaining.textContent();
  // L'utilisateur avance de ~270 m (vitesse réaliste, sinon le moteur rejette la position) : le restant doit diminuer sans rechargement.
  for (let i = 1; i <= 12; i++) {
    await context.setGeolocation({ latitude: 4.05, longitude: 9.7 + i * 0.0002, accuracy: 10 });
    await page.waitForTimeout(400);
  }
  await expect.poll(async () => remaining.textContent(), { timeout: 10_000 }).not.toBe(before);
});
