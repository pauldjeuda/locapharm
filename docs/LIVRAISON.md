# Livraison — état au 13 décembre 2026

Locapharm : application gratuite (Android, iOS) pour trouver une pharmacie à Douala et à Yaoundé et l'appeler. Sans compte, sans publicité, sans pistage. Angular 22, Ionic 9, Capacitor 9.

Branche de travail : `claude/compassionate-albattani-l9x596` (aucune PR ouverte, conformément aux consignes de la session).

## 1. Où récupérer le résultat

| Élément                                                        | Lien                                                             |
| -------------------------------------------------------------- | ---------------------------------------------------------------- |
| Dernier APK de test (7,06 Mo, `locapharm-1.0.0-b29953246.apk`) | https://github.com/pauldjeuda/locapharm/releases/tag/apk-latest  |
| CI `verify` + e2e, dernier commit `36341bf` : vert             | https://github.com/pauldjeuda/locapharm/actions/runs/49161674581 |
| Build Android, même commit : vert, APK publié                  | https://github.com/pauldjeuda/locapharm/actions/runs/49161674526 |
| Collecte réelle des données (workflow `data`) : verte          | https://github.com/pauldjeuda/locapharm/actions/runs/49154909430 |

L'APK est signé avec une clé de debug tant que les secrets de signature ne sont pas fournis (action n° 4). Il s'installe par-dessus l'APK précédent. C'est une version de test, pas une version de boutique.

## 2. Ce qui est livré et prouvé

| Élément                                                                                                                                                                                                         | Preuve                                                                                               |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Cœur métier : statut ouvert/fermé/garde (heure du Cameroun, UTC+1), horaires, proximité, recherche, base locale, synchronisation                                                                                | 288 tests unitaires (20 fichiers), `npm test`                                                        |
| Pipeline de données : OSM puis Overture, fusion (< 80 m et similarité de nom), conflits par priorité de source, validation des numéros, garde-fou (pas de publication si une ville perd plus de 20 %)           | 60 tests (`npm run test:scripts`), `data:validate`                                                   |
| Collecte réelle quotidienne (GitHub Actions, 03:17 UTC) : 267 fiches publiées, un fichier par ville avec empreinte sha256                                                                                       | run `data` ci-dessus, `docs/COUVERTURE.md`                                                           |
| Règle d'or d'affichage : une information absente n'apparaît pas (carte, listes, favoris, gardes) ; fonction pure `toPharmacyView`                                                                               | 13 tests dédiés, e2e `display.spec.ts` (aucun `undefined`, `null`, `N/A`, « À confirmer » à l'écran) |
| Fiche détail : sept lignes toujours présentes, « Non renseigné » quand la donnée manque (D-014)                                                                                                                 | captures vérifiées, e2e                                                                              |
| Carte (MapLibre, tuiles OpenFreeMap) : panneau à trois niveaux, filtres, recherche, dictée vocale, calques, vue 3D                                                                                              | e2e `status.spec.ts`, captures                                                                       |
| Itinéraire interne : aperçu, tracé, trois modes (piéton, moto, voiture) en icônes, guidage en direct, recalcul, écran d'arrivée                                                                                 | 54 tests du moteur et de l'estimation (simulateur), e2e `route.spec.ts`                              |
| Estimations de durée réalistes : congestion selon l'heure, détour des rues, temps restant par tronçons, « ~ » sur tout mode motorisé (D-015)                                                                    | `estimate.spec.ts`                                                                                   |
| Réglages : chaque réglage annoncé agit (retour haptique, mode économie automatique, rayon et ville par défaut, unités, langue, thème) ; les lignes qui ne peuvent pas fonctionner ne sont pas affichées (D-016) | tests `eco`, `haptics`, e2e `settings.spec.ts`                                                       |
| Favoris (cartes et glissement pour supprimer d'après la maquette), gardes, urgences, réglages, signalement par e-mail, pages légales, aide, diagnostic                                                          | build, lint, captures                                                                                |
| Distances toujours calculées depuis la position actuelle de l'utilisateur ; masquées si elle est inconnue (tri par nom)                                                                                         | tests `nearby`, captures                                                                             |
| Mise à jour intégrée hors boutique : vérification, téléchargement parallèle par tranches, empreinte SHA-256, installation                                                                                       | code Java compilé contre des bouchons, build Android vert                                            |
| Android et iOS : projets Capacitor, icônes, écrans de lancement, durcissement natif (`allowBackup=false`, trafic en clair interdit), APK minifié (R8)                                                           | `android/`, `ios/`, build Android vert                                                               |
| i18n français et anglais, parité contrôlée                                                                                                                                                                      | `check:i18n` : 512 clés                                                                              |
| Documentation : plan, avancement, décisions (D-001 à D-015), modèle de menaces, runbook, conformité, liste de publication, lettres d'autorisation, fiches boutique FR/EN, guide testeurs                        | `docs/`, `store/`                                                                                    |

`npm run verify` est vert : format, lint, types, i18n, chaînes interdites, tests, validation des données, build, budgets. Les 14 tests Playwright passent sur le code actuel (`npm run e2e`) et le CI les exécute.

## 3. Mesures

| Mesure                              | Valeur      | Budget   |
| ----------------------------------- | ----------- | -------- |
| JS initial (compressé)              | 262,5 Ko    | 350 Ko   |
| Jeu de données embarqué (compressé) | 13,8 Ko     | 1 536 Ko |
| APK release                         | 7,06 Mo     | —        |
| Tests unitaires                     | 288         | —        |
| Tests des scripts de données        | 60          | —        |
| Tests e2e                           | 14          | —        |
| Couverture de code                  | non mesurée | —        |

Le bundle initial brut dépasse l'avertissement Angular de 900 Ko (913 Ko) ; le budget retenu est celui du JS compressé (350 Ko), tenu.

## 4. Données publiées (`docs/COUVERTURE.md`, généré)

267 fiches : Douala 96 (OpenStreetMap 73, Overture 30), Yaoundé 171 (OpenStreetMap 163, Overture 20), les fiches communes aux deux sources étant fusionnées.

| Champ                                                                   | Douala | Yaoundé |
| ----------------------------------------------------------------------- | ------ | ------- |
| Téléphone valide                                                        | 16 %   | 15 %    |
| Rue                                                                     | 20 %   | 18 %    |
| Horaires lisibles                                                       | 3 %    | 1 %     |
| Site web                                                                | 9 %    | 2 %     |
| Quartier, repère, accès fauteuil, services, « vérifiée sur le terrain » | 0 %    | 0 %     |

Aucune garde publiée. Aucun numéro d'urgence vérifié. Trois paires à revoir dans `data/review.csv`. Cinq numéros partagés par deux fiches ont été retirés automatiquement (règle de validation). La couverture des téléphones et des horaires est faible : c'est l'état réel des sources ouvertes, aucune valeur n'a été complétée à la main ni inventée.

## 5. Ce qui n'est PAS fait, ou pas prouvé

- **Aucun test sur téléphone réel.** Tout ce qui touche à l'appareil est prouvé en simulation ou en navigateur seulement : rendu de la carte avec de vraies tuiles (non joignables depuis l'environnement de travail), glissement du panneau, APK minifié (si l'application plante au lancement, désactiver R8 dans `android/app/build.gradle`), adaptateur SQLite natif, localisation native, installation de la mise à jour.
- **Guidage jamais essayé sur le terrain.** Le moteur est testé en simulation. Les coefficients de congestion et de détour (D-015) sont des ordres de grandeur à calibrer avec de vrais trajets en moto et en voiture.
- **Aucun numéro d'urgence** : pas de source vérifiée ; l'écran dit « en cours de vérification ».
- **Aucune garde** : pas d'accord écrit des responsables ; l'écran Gardes affiche le message unique « Les gardes ne sont pas disponibles pour cette ville. »
- **Workflows jamais exécutés** : `ios`, `codeql`, `release`. La signature de production n'a pas été testée.
- **iOS** : projet présent, jamais compilé ni lancé.
- **R2** (service d'itinéraire dédié, signalements côté serveur, carte hors ligne par ville, photos) : non commencé. Le formulaire de signalement serveur est désactivé (`reportForm: false`) ; le signalement passe par e-mail.
- **Itinéraire** : le service public FOSSGIS actuel est réservé aux tests (D-007) ; il n'offre ni garantie ni profil moto. La durée moto est dérivée de la voiture.
- **Non réalisés** : Maestro, audit d'accessibilité axe, test de performance T-107, outil de saisie des gardes.
- **Captures d'écran des boutiques** : aucune fabriquée ; à fournir (action n° 20).
- **GitHub Pages** non activé : l'application fonctionne avec ses données embarquées et ne mentionne plus de faux « hors ligne » (D-008) ; les mises à jour de données sans nouvel APK attendent l'activation.

## 6. Décisions structurantes (détail : `docs/DECISIONS.md`)

- D-006 : mise à jour intégrée hors boutique (APK depuis la release GitHub, vérifié par empreinte).
- D-007 : itinéraire interne et guidage en direct, version de test.
- D-008 et D-009 : « hors ligne » affiché seulement si le système le confirme.
- D-010 : téléchargement de mise à jour par tranches parallèles.
- D-011 : distances calculées depuis la position réelle (masquées si elle est inconnue, D-012) ; « À confirmer » retiré de l'affichage ; attribution OpenStreetMap réduite à l'icône ⓘ de la carte, les mentions complètes restant dans Réglages > Mentions légales (obligation de licence).
- D-012 : règle d'or des données ; sources par priorité (surcharges manuelles, puis OSM, puis Overture).
- D-013 : la publication de l'APK ne déplace plus le tag `apk-latest` (le jeton n'a pas le droit de modifier les workflows).
- D-014 : fiche détail avec lignes toujours présentes (demande explicite de l'utilisateur, limitée à la fiche).
- D-015 : estimation des durées avec congestion et « ~ ».

## 7. Actions humaines restantes, par ordre de priorité

La liste complète et numérotée est dans `docs/A_FAIRE_HUMAIN.md`.

1. **Installer l'APK sur un téléphone réel** et dérouler : lancement (APK minifié), carte, panneau, fiche d'une pharmacie sans téléphone, distances après changement de ville, aperçu d'itinéraire, guidage, arrivée, mise à jour intégrée.
2. **Mesurer les durées** : un trajet réel en moto et un en voiture, aux heures de pointe et hors pointe ; comparer avec ce que l'application affiche et ajuster `src/app/core/nav/estimate.ts`.
3. **Vérifier 30 pharmacies par ville** sur le terrain ; renseigner les surcharges (`data/overrides/*.yml`) : téléphones, horaires, quartier, repère, services. C'est le levier principal de qualité des fiches.
4. **Fournir les secrets de signature** (n° 4, 22) pour que les mises à jour s'installent toujours par-dessus l'ancienne version.
5. **Renseigner `PUBLISHER_NAME` et `CONTACT_EMAIL`** ; relecture juridique (loi 2024/017, conditions, politique de confidentialité).
6. **Numéros d'urgence** : vérifier et saisir `data/emergency.json` (source et date obligatoires).
7. **Accords de garde** : envoyer les lettres de `docs/DEMANDE_AUTORISATION.md` ; déposer les fichiers reçus dans `data/duty/inbox/` avec l'autorisation écrite.
8. **Activer GitHub Pages** (n° 3, 19, 25) pour distribuer les données sans nouvel APK.
9. **Changer la branche par défaut** : le dépôt n'a pas de branche `main`, la branche par défaut est la branche de travail. À régler avant la première PR ; le workflow `data` s'appuie sur la branche par défaut.
10. **Supprimer** la branche périmée `data/refresh-20261213` (sans lien avec la collecte actuelle).
11. **Comptes de boutique** (Google Play, Apple Developer), captures réelles, test fermé de 12 testeurs pendant 14 jours.
12. **Décider de la suite R2 / R3** : service d'itinéraire dédié (Cloudflare et OpenRouteService), carte hors ligne, signalements serveur.
