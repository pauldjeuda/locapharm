// Génère src/app/core/config/env.generated.ts depuis les variables d'environnement (PLAN § 0.5).
// RELEASE=1 : échec si CONTACT_EMAIL ou PUBLISHER_NAME est vide.
import { writeFileSync } from 'node:fs';

const env = {
  dataBaseUrl: process.env.DATA_BASE_URL || 'https://pauldjeuda.github.io/locapharm/data/',
  contactEmail: process.env.CONTACT_EMAIL || '',
  publisherName: process.env.PUBLISHER_NAME || '',
  routingUrl: process.env.ROUTING_URL || '',
  reportUrl: process.env.REPORT_URL || '',
  release: process.env.RELEASE === '1',
};
if (!env.dataBaseUrl.endsWith('/')) env.dataBaseUrl += '/';
if (env.release) {
  const missing = ['contactEmail', 'publisherName'].filter((k) => !env[k]);
  if (missing.length) {
    console.error(
      `Release refusée : variables vides (${missing.map((m) => (m === 'contactEmail' ? 'CONTACT_EMAIL' : 'PUBLISHER_NAME')).join(', ')})`,
    );
    process.exit(1);
  }
}
writeFileSync(
  'src/app/core/config/env.generated.ts',
  `// Fichier généré par scripts/ci/gen-env.mjs : ne pas modifier à la main.\nexport const ENV = ${JSON.stringify(env, null, 2)} as const;\n`,
);
console.log('env.generated.ts écrit');
