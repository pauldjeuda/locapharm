# Livraison — état au 13 décembre 2026

## Ce qui est livré et prouvé

| Élément                                                                                                                                                                                 | Preuve                                                                                                                                            |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cœur métier (statut, horaires, proximité, recherche, SQLite, synchronisation)                                                                                                           | 201 tests Vitest, `npm test`                                                                                                                      |
| Pipeline de données (fusion, validation, publication, garde-fou de chute)                                                                                                               | 46 tests, `npm run test:scripts`                                                                                                                  |
| Interface R1 : splash, onboarding, permission, carte, filtres, recherche, fiche, gardes (3 états), favoris, réglages, urgences, signalement par e-mail, pages légales, aide, diagnostic | `npm run build` (JS initial 257 Ko compressés pour 350 Ko), lint sans erreur, 3 tests Playwright (`npm run e2e`), captures vérifiées visuellement |
| Android et iOS : projets Capacitor, icônes et écrans de lancement générés depuis le logo, durcissement natif (`allowBackup=false`, trafic en clair interdit)                            | fichiers `android/`, `ios/`                                                                                                                       |
| CI/CD : ci, android, ios, release, data, codeql ; signature par secrets                                                                                                                 | `.github/workflows/` (non exécutés : voir ci-dessous)                                                                                             |
| Documentation : modèle de menaces, runbook, conformité, liste de publication, notes techniques, lettres d'autorisation, fiches boutique FR/EN, guide testeurs                           | `docs/`, `store/`                                                                                                                                 |

`npm run verify` est vert (format, lint, types, i18n, chaînes interdites, tests, validation des données, build, budgets).

## Ce qui n'est PAS fait

- **Aucune pharmacie n'est embarquée** : Overpass est inaccessible depuis l'environnement d'exécution et la règle interdit d'en inventer. L'application affiche « aucune donnée » tant que le workflow `data` n'a pas tourné.
- **Aucun numéro d'urgence** : aucune source vérifiée ; l'écran dit « en cours de vérification ».
- **Aucune garde** : aucun accord écrit ; l'écran affiche « gardes inconnues ».
- **Non testé sur appareil** : adaptateur SQLite natif, localisation native, carte réelle (tuiles inaccessibles ici), build Gradle et Xcode, workflows GitHub.
- **R2 et R3** (routage, formulaire de signalement serveur, carte hors ligne, navigation guidée et simulateur) : non commencés ; drapeaux `route`, `navigation`, `reportForm` à `false`.
- **Maestro, axe, test de performance T-107, `measure_coverage.py`, outil de saisie des gardes, PR** : non réalisés (pas de PR créée, conformément aux consignes de la session).
- Couverture de tests des écrans : un test de composant seulement ; les parcours sont couverts par Playwright.

## Actions humaines, par priorité

1. Renseigner `PUBLISHER_NAME` et `CONTACT_EMAIL` ; relecture juridique (n° 10 de A_FAIRE_HUMAIN).
2. Lancer le workflow `data`, relire la file de revue, vérifier 30 pharmacies par ville sur le terrain.
3. Vérifier et saisir les numéros d'urgence (`data/emergency.json`).
4. Recette sur Android et iPhone réels ; corriger ce qui sort.
5. Demander les accords de garde (docs/DEMANDE_AUTORISATION.md).
6. Secrets de signature, GitHub Pages, épinglage des actions, captures d'écran réelles, comptes des boutiques.
7. Décider de la suite R2 / R3.

La liste complète et numérotée est dans docs/A_FAIRE_HUMAIN.md ; les décisions dans docs/DECISIONS.md.
