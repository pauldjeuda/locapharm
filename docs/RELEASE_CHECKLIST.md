# Liste de contrôle de publication

1. [ ] `PUBLISHER_NAME` et `CONTACT_EMAIL` définis (variables du dépôt) ; `RELEASE=1 npm run build:release` passe (sans eux, la publication est refusée).
2. [ ] Jeu de données réel publié (workflow `data`) ; au moins 30 fiches vérifiées par ville ; numéros d'urgence vérifiés.
3. [ ] `npm run verify` et `npm run e2e` verts sur `main`.
4. [ ] Recette sur téléphone Android réel et iPhone réel : onboarding, permission (accord, refus, GPS coupé), appel, itinéraire, hors ligne, mode sombre.
5. [ ] Secrets Android : `ANDROID_KEYSTORE_B64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`. Sauvegarder le keystore hors de git.
6. [ ] `package.json` et `app-config.ts` à la version voulue, puis étiquette `vX.Y.Z` identique : le workflow `release` produit l'AAB signé de la version **Play** (sans installation d'APK), avec un numéro toujours croissant.
7. [ ] Fiches boutique (`store/`), captures d'écran, politique de confidentialité hébergée sur une URL publique (`npm run site:privacy` la produit dans `site/`).
8. [ ] Tests internes Play Console puis TestFlight avant la mise en production.
