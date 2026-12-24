import { expect, test, type BrowserContext, type Page } from '@playwright/test';

/**
 * Parcours complet jusqu'à l'écran « Vous êtes arrivé ». Le service d'itinéraire simulé trace une ligne depuis la position
 * jusqu'à un point `roadGapM` avant la pharmacie (rue la plus proche) et annonce `distanceFactor` × la longueur réelle.
 */
interface Scenario {
  roadGapM?: number;
  distanceFactor?: number;
}
const M_PER_DEG = 111_195;
type Pt = { lat: number; lon: number };
/** À plus de 500 m de la pharmacie la plus proche : un départ trop proche ferait « arriver » sans rien prouver. */
const START: Pt = { lat: 4.005, lon: 9.7 };
const between = (a: Pt, b: Pt, t: number): Pt => ({
  lat: a.lat + (b.lat - a.lat) * t,
  lon: a.lon + (b.lon - a.lon) * t,
});
const dist = (a: Pt, b: Pt): number => Math.hypot(a.lat - b.lat, a.lon - b.lon) * M_PER_DEG;

test.use({ permissions: ['geolocation'], geolocation: { latitude: START.lat, longitude: START.lon, accuracy: 10 } });

async function startGuidance(page: Page, s: Scenario): Promise<{ dest: Pt; id: string }> {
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
  let dest: Pt | undefined;
  await page.route(/routing\.openstreetmap\.de/, (r) => {
    const m = /driving\/([\d.-]+),([\d.-]+);([\d.-]+),([\d.-]+)/.exec(r.request().url());
    const [lon1, lat1, lon2, lat2] = (m ?? []).slice(1).map(Number) as [number, number, number, number];
    const from = { lat: lat1, lon: lon1 };
    const to = { lat: lat2, lon: lon2 };
    dest ??= to;
    const end = between(from, to, Math.max(0.05, 1 - (s.roadGapM ?? 0) / dist(from, to)));
    const coordinates = Array.from({ length: 21 }, (_, i) => between(from, end, i / 20)).map((p) => [p.lon, p.lat]);
    const distance = dist(from, end) * (s.distanceFactor ?? 1);
    return r.fulfill({
      json: {
        code: 'Ok',
        routes: [
          {
            distance,
            duration: distance / 1.4,
            geometry: { type: 'LineString', coordinates },
            legs: [
              {
                steps: [
                  {
                    distance,
                    duration: distance / 1.4,
                    name: 'Rue Test',
                    maneuver: { type: 'depart', location: coordinates[0] },
                  },
                  { distance: 0, duration: 0, name: '', maneuver: { type: 'arrive', location: coordinates[20] } },
                ],
              },
            ],
          },
        ],
      },
    });
  });
  await page.goto('/');
  await expect(page).toHaveURL(/tabs\/map/, { timeout: 15_000 });
  await page
    .getByRole('button', { name: /^Itinéraire vers/ })
    .first()
    .click({ timeout: 15_000 });
  await page.getByRole('button', { name: /Démarrer l'itinéraire/ }).click({ timeout: 15_000 });
  await expect(page).toHaveURL(/\/navigate\//);
  expect(dist(START, dest as Pt)).toBeGreaterThan(300);
  return { dest: dest as Pt, id: /navigate\/([^/?]+)/.exec(page.url())?.[1] ?? '' };
}

/** Avance en ligne droite jusqu'à `stopM` mètres de la pharmacie, à une vitesse plausible, puis ne bouge plus. */
async function walk(context: BrowserContext, dest: Pt, stopM = 0): Promise<void> {
  const total = dist(START, dest);
  const n = Math.max(4, Math.ceil((total - stopM) / 20));
  for (let i = 1; i <= n; i++) {
    const p = between(START, dest, ((total - stopM) / total) * (i / n));
    await context.setGeolocation({ latitude: p.lat, longitude: p.lon, accuracy: 10 });
    await new Promise((r) => setTimeout(r, 450));
  }
}

const title = (page: Page) => page.getByRole('heading', { name: /Vous êtes arrivé/ });

test('arrivée simple : l’écran s’affiche, reste, puis « Terminer » ramène à la carte', async ({ page, context }) => {
  const { dest, id } = await startGuidance(page, {});
  await walk(context, dest);
  await expect(page).toHaveURL(new RegExp(`/arrived/${id}`), { timeout: 8000 });
  await expect(title(page)).toBeVisible();
  await page.waitForTimeout(1500);
  await expect(page).toHaveURL(new RegExp(`/arrived/${id}`));
  await page.getByRole('button', { name: /Terminer/ }).click();
  await expect(page).toHaveURL(/tabs\/map/);
  await page.waitForTimeout(1500);
  await expect(page).toHaveURL(/tabs\/map/);
});

test('longueur annoncée plus grande que le tracé', async ({ page, context }) => {
  const { dest } = await startGuidance(page, { distanceFactor: 1.2 });
  await walk(context, dest);
  await expect(title(page)).toBeVisible({ timeout: 8000 });
});

test('pharmacie en retrait de la rue : arrivée devant la porte', async ({ page, context }) => {
  const { dest } = await startGuidance(page, { roadGapM: 70 });
  await walk(context, dest);
  await expect(title(page)).toBeVisible({ timeout: 8000 });
});

test('l’utilisateur s’arrête à 25 m et ne bouge plus', async ({ page, context }) => {
  const { dest } = await startGuidance(page, {});
  await walk(context, dest, 25);
  await expect(title(page)).toBeVisible({ timeout: 8000 });
});

test('« Terminer » en cours de guidage ramène à la fiche, sans relancer l’itinéraire', async ({ page }) => {
  const { id } = await startGuidance(page, {});
  await page.getByRole('button', { name: /^Terminer/ }).click();
  await expect(page).toHaveURL(new RegExp(`/pharmacy/${id}`));
  await page.waitForTimeout(2000);
  await expect(page).toHaveURL(new RegExp(`/pharmacy/${id}`));
});

test('retour du téléphone en plein guidage : le guidage s’arrête, puis un nouveau trajet mène à l’arrivée', async ({
  page,
  context,
}) => {
  const { dest } = await startGuidance(page, {});
  await page.goBack();
  await expect(page).not.toHaveURL(/navigate/);
  await page
    .getByRole('button', { name: /^Itinéraire vers/ })
    .first()
    .click();
  await page.getByRole('button', { name: /Démarrer l'itinéraire/ }).click({ timeout: 15_000 });
  await expect(page).toHaveURL(/\/navigate\//);
  await walk(context, dest);
  await expect(title(page)).toBeVisible({ timeout: 8000 });
});

test('trop loin pour la détection : « Je suis arrivé » apparaît à proximité et ouvre l’écran d’arrivée', async ({
  page,
  context,
}) => {
  const { dest } = await startGuidance(page, {});
  const button = page.getByRole('button', { name: 'Je suis arrivé' });
  await expect(button).toHaveCount(0);
  await expect(page.getByText('Vous êtes arrivé')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Destination\. Répéter la consigne/ })).toBeVisible();
  await walk(context, dest, 90);
  await expect(button).toBeVisible();
  const speed = await page.getByText('KM/H').boundingBox();
  const cta = await button.boundingBox();
  expect((speed?.y ?? 0) + (speed?.height ?? 0)).toBeLessThan((cta?.y ?? 0) - 40);
  await button.click();
  await expect(title(page)).toBeVisible();
});

test('l’arrivée est annoncée à voix haute, sans être coupée aussitôt', async ({ page, context }) => {
  await page.addInitScript(() => {
    const calls: string[] = [];
    (window as unknown as { calls: string[] }).calls = calls;
    speechSynthesis.speak = (u) => void calls.push(u.text);
    speechSynthesis.cancel = () => void calls.push('STOP');
  });
  const { dest } = await startGuidance(page, {});
  await walk(context, dest);
  await expect(title(page)).toBeVisible({ timeout: 8000 });
  await page.waitForTimeout(1000);
  const calls = await page.evaluate(() => (window as unknown as { calls: string[] }).calls);
  expect(calls.at(-1)).toBe('Vous êtes arrivé. La pharmacie est tout près.');
});

test('retour du téléphone sur l’écran d’arrivée, puis nouveau trajet vers la même pharmacie', async ({
  page,
  context,
}) => {
  const { dest } = await startGuidance(page, {});
  await walk(context, dest);
  await expect(title(page)).toBeVisible({ timeout: 8000 });
  await page.goBack();
  await expect(page).toHaveURL(/tabs\/map/);
  await context.setGeolocation({ latitude: START.lat, longitude: START.lon, accuracy: 10 });
  await page.waitForTimeout(500);
  await page
    .getByRole('button', { name: /^Itinéraire vers/ })
    .first()
    .click();
  await page.getByRole('button', { name: /Démarrer l'itinéraire/ }).click({ timeout: 15_000 });
  await expect(page).toHaveURL(/\/navigate\//);
  await page.waitForTimeout(1500);
  await expect(page).toHaveURL(/\/navigate\//);
});
