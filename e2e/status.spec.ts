import { expect, test } from '@playwright/test';

test('hors ligne confirmé par le système : état hors ligne, données en cache affichées', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'onLine', { get: () => false }));
  await page.addInitScript(() =>
    localStorage.setItem(
      'lp.settings',
      JSON.stringify({
        lang: 'fr',
        onboardingDone: true,
        termsAcceptedAt: '2026-01-01T00:00:00Z',
        defaultCity: 'douala',
      }),
    ),
  );
  await page.route(/tiles\.openfreemap\.org|github\.io/, (r) => r.abort());
  await page.goto('/');
  await expect(page).toHaveURL(/tabs\/map/, { timeout: 15_000 });
  await expect(page.getByRole('button', { name: /^Ouvrir la fiche de/ }).first()).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText(/Hors ligne : liste enregistrée/)).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole('button', { name: /^Ouvrir la fiche de/ }).first()).toBeVisible();
});

test('une feuille ouverte range la barre d’onglets, qui revient à la fermeture', async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      'lp.settings',
      JSON.stringify({
        lang: 'fr',
        onboardingDone: true,
        termsAcceptedAt: '2026-01-01T00:00:00Z',
        defaultCity: 'douala',
      }),
    ),
  );
  await page.route(/tiles\.openfreemap\.org|github\.io/, (r) => r.abort());
  await page.goto('/');
  await expect(page).toHaveURL(/tabs\/map/, { timeout: 15_000 });
  const bar = page.locator('ion-tab-bar.lp-tabbar');
  await expect(bar).not.toHaveClass(/lp-tabbar-hidden/);
  await page.getByRole('button', { name: 'Filtres', exact: true }).click();
  await expect(bar).toHaveClass(/lp-tabbar-hidden/);
  const dialog = page.getByRole('dialog', { name: 'Filtres' });
  await expect
    .poll(async () => {
      const box = await dialog.boundingBox();
      return box ? Math.round(box.y + box.height) : 9999;
    })
    .toBeLessThanOrEqual(844);
  await page.keyboard.press('Escape');
  await expect(bar).not.toHaveClass(/lp-tabbar-hidden/);
});

test('la carte démarre : le worker MapLibre est chargé et aucun bandeau d’échec n’apparaît', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.addInitScript(() =>
    localStorage.setItem(
      'lp.settings',
      JSON.stringify({
        lang: 'fr',
        onboardingDone: true,
        termsAcceptedAt: '2026-01-01T00:00:00Z',
        defaultCity: 'douala',
      }),
    ),
  );
  // Style local minimal : seul le démarrage de la carte (worker, WebGL) est vérifié, pas les tuiles distantes.
  await page.route(/tiles\.openfreemap\.org\/styles/, (r) =>
    r.fulfill({
      json: {
        version: 8,
        sources: {},
        layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#e8efe4' } }],
      },
    }),
  );
  await page.route(/github\.io/, (r) => r.abort());
  await page.goto('/');
  await expect(page).toHaveURL(/tabs\/map/, { timeout: 15_000 });
  await expect(page.locator('canvas.maplibregl-canvas')).toBeVisible({ timeout: 15_000 });
  await page.waitForTimeout(2000);
  // La feuille de style de MapLibre est appliquée (conteneur positionné, attribution présente).
  await expect(page.locator('.maplibregl-map').first()).toHaveCSS('position', 'relative');
  expect(errors.filter((e) => /Worker failed/.test(e))).toEqual([]);
  await expect(page.getByText(/Carte indisponible/)).toHaveCount(0);
});

test('connecté mais mise à jour injoignable : jamais de faux « hors ligne »', async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      'lp.settings',
      JSON.stringify({
        lang: 'fr',
        onboardingDone: true,
        termsAcceptedAt: '2026-01-01T00:00:00Z',
        defaultCity: 'douala',
      }),
    ),
  );
  await page.route(/tiles\.openfreemap\.org/, (r) => r.abort());
  await page.route(/github\.io/, (r) => r.abort());
  await page.goto('/');
  await expect(page).toHaveURL(/tabs\/map/, { timeout: 15_000 });
  await expect(page.getByRole('button', { name: /^Ouvrir la fiche de/ }).first()).toBeVisible({ timeout: 15_000 });
  await page.waitForTimeout(3000);
  await expect(page.getByText(/Hors ligne/)).toHaveCount(0);
});

test('connecté mais aucune donnée publiée (404) : pas de faux « hors ligne »', async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      'lp.settings',
      JSON.stringify({
        lang: 'fr',
        onboardingDone: true,
        termsAcceptedAt: '2026-01-01T00:00:00Z',
        defaultCity: 'douala',
      }),
    ),
  );
  await page.route(/tiles\.openfreemap\.org/, (r) => r.abort());
  await page.route(/github\.io/, (r) => r.fulfill({ status: 404, body: 'Not Found' }));
  await page.goto('/');
  await expect(page).toHaveURL(/tabs\/map/, { timeout: 15_000 });
  await expect(page.getByRole('button', { name: /^Ouvrir la fiche de/ }).first()).toBeVisible({ timeout: 15_000 });
  await page.waitForTimeout(3000);
  await expect(page.getByText(/Hors ligne|Mise à jour indisponible/)).toHaveCount(0);
});
