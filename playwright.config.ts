import { defineConfig } from '@playwright/test';

/** Serveur statique sur le build de production ; aucun réseau externe n'est requis (données et tuiles simulées). */
export default defineConfig({
  testDir: 'e2e',
  timeout: 30_000,
  fullyParallel: true,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: 'http://localhost:4300',
    viewport: { width: 390, height: 844 },
    locale: 'fr-FR',
    trace: 'off',
    launchOptions: { executablePath: process.env['CHROME_PATH'] || undefined, args: ['--no-sandbox'] },
  },
  webServer: {
    command: 'npx http-server dist/locapharm/browser -p 4300 -s --proxy http://localhost:4300?',
    url: 'http://localhost:4300',
    reuseExistingServer: true,
    timeout: 30_000,
  },
});
