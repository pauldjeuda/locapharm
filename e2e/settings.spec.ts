import { expect, test } from '@playwright/test';

const FORBIDDEN = /\b(undefined|null|NaN|N\/A)\b|non configurée|\{\{|À confirmer/i;

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (localStorage.getItem('lp.settings')) return;
    localStorage.setItem(
      'lp.settings',
      JSON.stringify({ lang: 'fr', onboardingDone: true, termsAcceptedAt: '2026-01-01T00:00:00Z' }),
    );
  });
  await page.route(/tiles\.openfreemap\.org|github\.io/, (r) => r.abort());
});

const openSettings = async (page: import('@playwright/test').Page): Promise<void> => {
  await page.goto('/tabs/map');
  await page.locator('ion-tab-button', { hasText: 'Réglages' }).click();
  await expect(page.getByRole('heading', { name: 'Affichage' })).toBeVisible();
};

test('réglages : rien d’annoncé qui ne marche pas (contact, mise à jour hors Android)', async ({ page }) => {
  await openSettings(page);
  expect(await page.locator('body').innerText()).not.toMatch(FORBIDDEN);
  await expect(page.getByText("Contacter l'éditeur")).toHaveCount(0);
  await expect(page.getByText('Signaler un bug')).toHaveCount(0);
  await expect(page.getByText('Vérifier la mise à jour')).toHaveCount(0);
});

test('réglages : le rayon par défaut s’applique tout de suite aux filtres de la carte', async ({ page }) => {
  await openSettings(page);
  await page
    .locator('lp-settings-page')
    .getByRole('slider', { name: /rayon/i })
    .evaluate((el: HTMLInputElement) => {
      el.value = '12';
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
  await expect
    .poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('lp.filters') ?? '{}').radiusKm))
    .toBe(12);
});

test('réglages : la ville par défaut change la ville de la carte', async ({ page }) => {
  await openSettings(page);
  await page.getByRole('radiogroup', { name: 'Ville par défaut' }).getByRole('radio', { name: 'Yaoundé' }).click();
  await expect
    .poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('lp.settings') ?? '{}').defaultCity))
    .toBe('yaounde');
  await page.locator('ion-tab-button', { hasText: 'Carte' }).click();
  await expect(page.getByText('Yaoundé').first()).toBeVisible();
});

test('politique de confidentialité : pas de texte de remplacement sans éditeur ni contact', async ({ page }) => {
  await page.goto('/legal/privacy');
  await expect(page.getByText('Sans compte.')).toBeVisible();
  const text = await page.locator('body').innerText();
  expect(text).not.toMatch(FORBIDDEN);
  expect(text).not.toContain('Responsable');
  expect(text).not.toContain('Vos droits');
});

test('réglages : date réelle des données et accord d’itinéraire que l’on peut retirer', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('lp.routeConsent', 'routing.openstreetmap.de'));
  // Démarrage normal : les données sont chargées par l'écran d'accueil.
  await page.goto('/');
  await page.waitForURL(/tabs\/map/);
  await page.locator('ion-tab-button', { hasText: 'Réglages' }).click();
  await expect(page.getByText(/Date des données :\s+\d+ \S+ 2026/)).toBeVisible();
  const sw = page.getByRole('switch', { name: "Calculer l'itinéraire en ligne" });
  await expect(sw).toHaveAttribute('aria-checked', 'true');
  await sw.click();
  await expect(sw).toHaveAttribute('aria-checked', 'false');
  expect(await page.evaluate(() => localStorage.getItem('lp.routeConsent'))).toBeNull();
});

test('gardes et horaires : aucune promesse tant que les données manquent', async ({ page }) => {
  // Un filtre mémorisé par une ancienne version ne doit pas vider la liste.
  await page.addInitScript(() =>
    localStorage.setItem('lp.filters', JSON.stringify({ radiusKm: 5, statuses: ['ouverte'], sort: 'distance' })),
  );
  await page.goto('/');
  await page.waitForURL(/tabs\/map/);
  await expect(page.getByRole('button', { name: /^Ouvrir la fiche de/ }).nth(3)).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText('Ouvertes', { exact: true })).toHaveCount(0);
  await expect(page.getByText('24h/24', { exact: true })).toHaveCount(0);
  expect(await page.locator('body').innerText()).not.toMatch(/garde/i);
});

test('arrêt à distance : le guidage coupé laisse l’application de cartes, et le message s’affiche', async ({
  page,
}) => {
  await page.unroute(/tiles\.openfreemap\.org|github\.io/);
  await page.route(/tiles\.openfreemap\.org/, (r) => r.abort());
  await page.route(/github\.io/, async (r) => {
    // Le même jeu de données que celui de l'application : seules les consignes changent.
    const m = JSON.parse(await (await page.request.get('/assets/data/manifest.json')).text());
    m.app.disabled = ['route'];
    m.app.notice = { fr: 'Guidage suspendu', en: 'Guidance paused' };
    await r.fulfill({ json: m });
  });
  await page.addInitScript(() => {
    (window as unknown as { opened: string[] }).opened = [];
    window.open = ((u: string) => {
      (window as unknown as { opened: string[] }).opened.push(String(u));
      return null;
    }) as typeof window.open;
  });
  await page.goto('/');
  await page.waitForURL(/tabs\/map/);
  await page
    .getByRole('button', { name: /^Ouvrir la fiche de/ })
    .first()
    .waitFor();
  await expect(page.getByText('Guidage suspendu')).toBeAttached({ timeout: 15_000 });
  await page
    .getByRole('button', { name: /^Itinéraire vers/ })
    .first()
    .click();
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { opened: string[] }).opened[0] ?? ''))
    .toContain('google.com/maps/dir');
  expect(page.url()).toContain('/tabs/map');
});
