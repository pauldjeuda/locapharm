# Actions humaines

Chaque ligne : quoi, pourquoi, étapes, effet tant que ce n'est pas fait.

1. **Autorisation pour les gardes** — sans accord écrit, aucune garde n'est publiée (« gardes inconnues »). Lettres prêtes : `docs/DEMANDE_AUTORISATION.md`.
2. **`CONTACT_EMAIL` et `PUBLISHER_NAME`** — variables de build ; la release de production échoue tant qu'elles sont vides.
3. **GitHub Pages (source : Actions) et protection de `main`** — Settings > Pages ; Settings > Branches.
4. **Signature Android** — lancer `scripts/ci/setup-signing.sh` sur sa machine, sauvegarder la clé en deux lieux. Sans cela : seuls des artefacts `-debug`.
5. **Comptes Google Play, vérification développeur Android, Apple Developer.**
6. **12 testeurs au moins pendant 14 jours** (test fermé Play).
7. **Comptes Cloudflare et OpenRouteService** (R2).
8. **Vérification terrain** de 30 pharmacies par ville et des numéros d'urgence.
9. **Recette sur téléphone réel**, Android et iPhone.
10. **Relecture juridique** (loi 2024/017, conditions, politique de confidentialité).
11. **Accès `gh`** : le jeton de l'environnement d'exécution n'a pas passé `gh auth status` ; vérifier la poussée.
12. **Numéros d'urgence** : vérifier et renseigner `data/emergency.json` (source et date obligatoires).
13. **Jours fériés islamiques** : compléter `data/holidays.json`.
14. **Premier import des pharmacies** : lancer le workflow `data` (Overpass est bloqué depuis l'environnement d'exécution), puis relire `data/review-queue`.
15. **Lien « réglages de l'application » sur Android** : nécessite un plugin natif ; repli actuel : message d'instructions.
16. **Validation sur appareil** de l'adaptateur SQLite natif (`CapacitorSqlDb`) et de la carte (style `positron`, tuiles OpenFreeMap non joignables depuis l'environnement d'exécution).
17. **Épingler les actions GitHub par SHA** (`npx pinact run`) : impossible de vérifier les SHA depuis l'environnement d'exécution.
18. **Variables et secrets du dépôt** : `PUBLISHER_NAME`, `CONTACT_EMAIL` (variables) ; secrets de signature Android listés dans RELEASE_CHECKLIST.
19. **Activer GitHub Pages** sur la branche de publication des données ; vérifier l'URL `dataBaseUrl` (`scripts/ci/gen-env.mjs`).
20. **Fournir des captures d'écran** réelles pour les boutiques (aucune n'est fabriquée).
21. **Test de performance T-107** (Playwright, ralentissement CPU ×4, 2000 points) : non exécuté faute de données réelles.
22. **Clé de signature stable pour la mise à jour intégrée** : Android refuse une mise à jour signée avec une autre clé. Ajouter les secrets `ANDROID_KEYSTORE_B64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD` (voir RELEASE_CHECKLIST). Sans eux, le workflow garde une clé de debug dans le cache GitHub, qui peut être perdue (inactivité, changement de branche) ; l'application doit alors être désinstallée puis réinstallée une fois.
23. **Worker d'itinéraire** (PLAN § 10) : créer le compte Cloudflare, la clé OpenRouteService, déployer le Worker, puis régler `routingEndpoints` dans `app-config.ts`. Le service FOSSGIS actuel est réservé aux tests (D-007).
24. **Recette terrain du guidage** : parcours à pied et à moto à Douala et Yaoundé (sortie de tracé, tunnels, GPS faible, arrivée, voix). Le moteur est testé en simulation, jamais sur le terrain.
25. **Publier les données** : l'adresse `dataBaseUrl` (GitHub Pages) répond 404 tant que Pages n'est pas activé. L'application fonctionne avec les données embarquées et ne signale plus de faux « hors ligne » (D-008). Activer Pages (n° 19) pour recevoir les mises à jour de données sans nouvel APK.

- `CONTACT_EMAIL` : une fois renseigné, le signalement passe par courriel au lieu de la note OpenStreetMap anonyme (D-017).

- Urgences : recouper 112 / 119 / 117 / 113 / 118 avec une source officielle (ART, ministère de la Santé, SAMU) puis corriger `src/app/core/emergency/numbers.ts` si besoin (D-018).

- Logo : vérifier sur un vrai téléphone l'icône (ronde, carrée arrondie, thématique Android 13+), le splash (clair et sombre, Android 12+ et plus ancien) et l'en-tête, puis produire les captures d'écran pour la fiche Play (D-019).

- Lieux à vérifier : valider `docs/LIEUX_A_VERIFIER.md` (fiches en attente, noms ambigus, doublons), puis noter les décisions dans `data/quarantine.yml` (D-029).

- Politique de confidentialité : `site/confidentialite.html` et `site/privacy.html` sont des brouillons tant que l'éditeur et le contact ne sont pas définis. Relecture juridique, puis hébergement (D-029).
