// Annonce une nouvelle version aux téléphones abonnés (Firebase Cloud Messaging, API v1). Lancé par android.yml.
// Usage : FIREBASE_SERVICE_ACCOUNT='<json>' node scripts/ci/notify-update.mjs 1.0.0 12345
import { createSign } from 'node:crypto';

const TEXTS = {
  fr: (v) => ({ title: 'Nouvelle version de Locapharm', body: `La version ${v} est prête. Touchez pour l'installer.` }),
  en: (v) => ({ title: 'New version of Locapharm', body: `Version ${v} is ready. Tap to install it.` }),
};

export function buildMessage(lang, version, build) {
  return {
    message: {
      topic: `maj-android-${lang}`,
      notification: TEXTS[lang](version),
      data: { lp: 'update', build: String(build) },
      android: {
        // Une annonce remplace la précédente, et n'est plus livrée après 3 jours.
        collapse_key: 'maj',
        ttl: '259200s',
        notification: { channel_id: 'maj', tag: 'maj', icon: 'ic_stat_locapharm', color: '#3F5A36' },
      },
    },
  };
}

export function signJwt(account, nowS) {
  const enc = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const head = enc({ alg: 'RS256', typ: 'JWT' });
  const claims = enc({
    iss: account.client_email,
    scope: 'https://www.googleapis.com/auth/firebase.messaging',
    aud: 'https://oauth2.googleapis.com/token',
    iat: nowS,
    exp: nowS + 600,
  });
  const sig = createSign('RSA-SHA256').update(`${head}.${claims}`).sign(account.private_key, 'base64url');
  return `${head}.${claims}.${sig}`;
}

export async function notify(account, version, build, http = fetch) {
  const auth = await http('https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: signJwt(account, Math.floor(Date.now() / 1000)),
    }),
  });
  if (!auth.ok) throw new Error(`authentification Google refusée (HTTP ${auth.status})`);
  const { access_token: token } = await auth.json();
  for (const lang of Object.keys(TEXTS)) {
    const res = await http(`https://fcm.googleapis.com/v1/projects/${account.project_id}/messages:send`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(buildMessage(lang, version, build)),
    });
    if (!res.ok) throw new Error(`envoi ${lang} refusé (HTTP ${res.status})`);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [version, build] = process.argv.slice(2);
  try {
    // Ne jamais afficher le contenu du secret, même s'il est mal formé.
    let account;
    try {
      account = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT ?? '');
    } catch {
      throw new Error('FIREBASE_SERVICE_ACCOUNT : JSON illisible');
    }
    await notify(account, version, build);
    console.log(`annonce envoyée : ${version} (${build})`);
  } catch (e) {
    console.error(`annonce impossible : ${e.message}`);
    process.exit(1);
  }
}
