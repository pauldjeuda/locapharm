import { expect, test, type Page } from '@playwright/test';

/**
 * Trajet complet, position par position : chaque valeur affichée est comparée à une valeur calculée à part
 * (longueurs WGS84 fournies par GeographicLib : 0,001° = 111,042 m vers l'est et 110,579 m vers le nord à cette latitude).
 */
const START = { lat: 4.05, lon: 9.7 };
const EAST = 111.042 * 10;
const NORTH = 110.579 * 10;
const TOTAL = EAST + NORTH;
const D = 0.001;
const coords = [
  ...Array.from({ length: 11 }, (_, i) => [START.lon + i * D, START.lat]),
  ...Array.from({ length: 10 }, (_, i) => [START.lon + 10 * D, START.lat + (i + 1) * D]),
];
const osrm = {
  code: 'Ok',
  routes: [
    {
      distance: 2220,
      duration: 1500,
      geometry: { type: 'LineString', coordinates: coords },
      legs: [
        {
          steps: [
            { distance: 1110, duration: 750, name: 'Rue Test', maneuver: { type: 'depart', location: coords[0] } },
            {
              distance: 1110,
              duration: 750,
              name: 'Avenue Fin',
              maneuver: { type: 'turn', modifier: 'left', location: coords[10] },
            },
            { distance: 0, duration: 0, name: '', maneuver: { type: 'arrive', location: coords[20] } },
          ],
        },
      ],
    },
  ],
};
test.use({
  permissions: ['geolocation'],
  geolocation: { latitude: START.lat, longitude: START.lon, accuracy: 6 },
  viewport: { width: 390, height: 844 },
});

async function guide(page: Page): Promise<void> {
  await page.addInitScript(() => {
    localStorage.setItem(
      'lp.settings',
      JSON.stringify({ lang: 'fr', onboardingDone: true, termsAcceptedAt: '2026-01-01T00:00:00Z' }),
    );
    localStorage.setItem('lp.routeConsent', 'routing.openstreetmap.de');
  });
  await page.route(/github\.io/, (r) => r.abort());
  await page.route(/tiles\.openfreemap\.org/, (r) =>
    /styles/.test(r.request().url())
      ? r.fulfill({
          json: {
            version: 8,
            sources: {},
            layers: [],
            glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
          },
        })
      : r.abort(),
  );
  await page.route(/routing\.openstreetmap\.de/, (r) => r.fulfill({ json: osrm }));
  await page.goto('/');
  await page
    .getByRole('button', { name: /^Itinéraire vers/ })
    .first()
    .click({ timeout: 15_000 });
  await page.getByRole('tab', { name: /À pied/ }).click({ timeout: 15_000 });
  await page.getByRole('button', { name: /Démarrer l'itinéraire/ }).click();
  await expect(page.locator('[data-puck]')).toBeVisible();
}

/** « 830 m » ou « 1,2 km » en mètres, avec la moitié de l'arrondi affiché comme tolérance. */
const read = (txt: string): { m: number; tol: number } => {
  const [, n = '', unit] = /([\d,]+)\s(km|m)/.exec(txt) ?? [];
  const v = Number(n.replace(',', '.'));
  return unit === 'km' ? { m: v * 1000, tol: 51 } : { m: v, tol: 6 };
};

test('trajet complet : distance, reste, durée, heure et consigne exacts à chaque position', async ({
  page,
  context,
}) => {
  test.setTimeout(150_000);
  await guide(page);
  const banner = page.getByRole('button', { name: /Répéter la consigne/ });
  const bar = page.locator('[data-nav="remaining"]');
  let checked = 0;
  for (let m = 40; m < TOTAL - 40; m += 40) {
    const onFirst = m <= EAST;
    await context.setGeolocation({
      latitude: START.lat + (onFirst ? 0 : ((m - EAST) / NORTH) * 10 * D),
      longitude: START.lon + Math.min(1, m / EAST) * 10 * D,
      accuracy: 6,
    });
    const next = onFirst ? EAST - m : TOTAL - m;
    const close = async (get: () => Promise<string | null>, want: number): Promise<void> => {
      await expect
        .poll(
          async () => {
            const r = read((await get()) ?? '');
            return Math.abs(r.m - want) <= r.tol ? 'ok' : `${r.m} affiché, ${Math.round(want)} attendu`;
          },
          { timeout: 5000, message: `à ${Math.round(m)} m du départ` },
        )
        .toBe('ok');
    };
    // À moins de 20 m après le virage, l'ancienne et la nouvelle consigne sont toutes deux admises.
    if (Math.abs(m - EAST) > 20) {
      await close(() => banner.getAttribute('aria-label'), next);
      await expect(banner).toHaveAttribute('aria-label', onFirst ? /Tournez à gauche/ : /Destination|arrivé/);
    }
    await close(() => bar.textContent(), TOTAL - m);
    // Durée : 750 s par tronçon, au prorata ; heure = maintenant + durée affichée.
    const left = onFirst ? 750 * (1 - m / EAST) + 750 : 750 * ((TOTAL - m) / NORTH);
    const min = Math.max(1, Math.round(left / 60));
    const minutes = async (): Promise<number> =>
      Number(/(\d+) min/.exec((await bar.locator('..').textContent()) ?? '')?.[1]);
    const slack = Math.abs(((left / 60) % 1) - 0.5) < 0.06 ? 1 : 0;
    await expect
      .poll(async () => Math.abs((await minutes()) - min), { timeout: 5000, message: `durée à ${m} m` })
      .toBeLessThanOrEqual(slack);
    const shown = await minutes();
    const clock = /(\d\d):(\d\d)/.exec((await bar.textContent()) ?? '');
    const cameroon = new Date(Date.now() + 3_600_000 + shown * 60_000);
    const diff = Number(clock?.[1]) * 60 + Number(clock?.[2]) - cameroon.getUTCHours() * 60 - cameroon.getUTCMinutes();
    expect(Math.abs(diff) % 1439, `heure à ${m} m`).toBeLessThanOrEqual(1);
    await expect(page).toHaveURL(/\/navigate\//);
    checked++;
    await page.waitForTimeout(700);
  }
  expect(checked).toBeGreaterThan(50);
  // Arrivée : seulement au bout.
  await context.setGeolocation({ latitude: START.lat + 10 * D, longitude: START.lon + 10 * D, accuracy: 6 });
  await expect(page).toHaveURL(/\/arrived\//, { timeout: 15_000 });
});

test('flèche dessinée au bon endroit sur la carte (comparée à la destination)', async ({ page, context }) => {
  await guide(page);
  await page.getByRole('button', { name: "Vue d'ensemble" }).click();
  const puck = async (): Promise<{ x: number; y: number }> => {
    await page.waitForTimeout(1500);
    const b = await page.locator('[data-puck]').boundingBox();
    return { x: (b?.x ?? 0) + (b?.width ?? 0) / 2, y: (b?.y ?? 0) + (b?.height ?? 0) / 2 };
  };
  const go = async (from: number, to: number): Promise<void> => {
    for (let l = from; l <= to + 1e-9; l += 0.3) {
      await context.setGeolocation({ latitude: START.lat, longitude: START.lon + l * D, accuracy: 6 });
      await page.waitForTimeout(650);
    }
  };
  // Départ à 330 m : plus près, le bouton « Je suis arrivé » change la hauteur du panneau, donc le cadrage.
  await go(0.3, 3);
  const a = await puck();
  await go(3.3, 6);
  const b = await puck();
  await go(6.3, 9);
  const c = await puck();
  // Mêmes distances sur le terrain, mêmes distances à l'écran, sans dérive verticale.
  expect(Math.abs(b.x - a.x - (c.x - b.x))).toBeLessThan(2.5);
  expect(Math.abs(c.y - a.y)).toBeLessThan(1.5);
});

test('fausse localisation à 600 m (antenne-relais) : ignorée, le guidage ne bouge pas', async ({ page, context }) => {
  await guide(page);
  for (let i = 1; i <= 4; i++) {
    await context.setGeolocation({ latitude: START.lat, longitude: START.lon + i * 0.0003, accuracy: 6 });
    await page.waitForTimeout(700);
  }
  const bar = page.locator('[data-nav="remaining"]');
  const before = await bar.textContent();
  await context.setGeolocation({ latitude: START.lat - 0.0054, longitude: START.lon, accuracy: 900 });
  await page.waitForTimeout(1200);
  expect((await bar.textContent())?.split('·')[0]).toBe(before?.split('·')[0]);
  await expect(page).toHaveURL(/\/navigate\//);
});
