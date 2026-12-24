# Avancement

États : `à faire`, `en cours`, `fait`, `bloqué-humain`.

| ID    | Tâche                                                                                                                                                   | État     | Commit  | Preuve                                                                         |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | ------- | ------------------------------------------------------------------------------ |
| T-001 | Dépôt, CLAUDE.md, docs, licences                                                                                                                        | fait     | 1fa4807 | docs/ présents                                                                 |
| T-010 | Cœur métier : statut, horaires, proximité, recherche, SQLite, synchro                                                                                   | fait     | 1fa4807 | 199 tests Vitest                                                               |
| T-011 | Pipeline de données (fusion, validation, publication, garde-fou)                                                                                        | fait     | 1fa4807 | 46 tests scripts                                                               |
| T-020 | Bibliothèque de composants partagés et i18n FR/EN (360 clés)                                                                                            | fait     |         | build + lint                                                                   |
| T-030 | Écrans : splash, onboarding, permission, carte, filtres, recherche, fiche, gardes, favoris, réglages, urgences, signalement R1, légal, aide, diagnostic | fait     |         | build, lint, 10 tests e2e ; recette sur appareil à faire (A_FAIRE_HUMAIN n° 9) |
| T-040 | Plateformes natives Android et iOS, icônes, splash                                                                                                      | en cours |         | APK construit par la CI ; iOS jamais compilé                                   |
| T-050 | CI/CD, store/, docs de conformité                                                                                                                       | fait     |         | CI et build Android verts ; workflows ios, codeql, release jamais exécutés     |
| T-060 | R2 et R3 (derrière drapeaux)                                                                                                                            | en cours |         | R3 : aperçu, guidage et arrivée livrés en version de test ; R2 non commencé    |

## Itinéraire interne et suivi en direct

- Aperçu `/route/:lpId`, guidage `/navigate/:lpId`, arrivée `/arrived/:lpId` ; carte d'itinéraire dédiée (tracé, position en direct, caméra qui suit).
- Suivi de position continu (carte et guidage), arrêté en arrière-plan.
- Correction du panneau : les boutons de la liste et le chevron reçoivent de nouveau les clics.
- Preuve : `npm run verify`, tests unitaires du moteur (simulation), e2e `route.spec.ts` (position simulée qui avance, restant qui diminue). Non prouvé : rendu des tuiles et recette terrain (A_FAIRE_HUMAIN n° 16, 23, 24).

## Audit des écrans (carte vide, maquettes)

- **Cause de la carte vide** : MapLibre 6 charge son worker (`maplibre-gl-worker.mjs`) à côté du bundle ; le fichier n'était pas copié, le worker échouait (« Worker failed to load »). Les fichiers sont copiés dans `assets/maplibre/` et l'URL est fournie par `core/map/ml-loader.ts`. Prouvé par e2e (worker chargé, canevas visible). Les tuiles distantes restent non vérifiables depuis l'environnement (A_FAIRE_HUMAIN n° 16).
- Carte : le centre tient compte de la liste (zone visible au-dessus du panneau).
- Fiche pharmacie refaite d'après la maquette (titre et statut, adresse, distance, carte, horaires, téléphone, barre d'action) avec des données réelles uniquement ; services, « officine certifiée » et mentions de l'Ordre non repris : aucune source.
- Écart volontaire : durées « min à pied » et carte SAMU de la maquette non reprises (durée non calculée sans itinéraire, numéros non vérifiés).
- État hors ligne compact, date absente gérée.
- Le CSS de MapLibre n'était pas inclus (marqueurs et conteneur cassés) : chargé avec la carte. Build Android : 3 essais Gradle en cas de panne réseau Maven.

- [x] Sprint correctifs 3 : liste plein écran, marge barre système, faux « hors ligne » (D-009), aperçu d’itinéraire fidèle à la maquette. À valider sur appareil avec le prochain APK.

- [x] Carte : bouton de filtre (badge) à côté de la recherche, micro (dictée du navigateur, repli explicite si indisponible), boutons boussole/vue 3D et calques (plan auto/clair/sombre). Pas de bouton « trafic » : aucune donnée.

- [x] Données et affichage « règle d’or » : champs rue/accès fauteuil/site/services, rapport COUVERTURE.md, review.csv, collecte quotidienne, toPharmacyView + tests, captures (fiches complète/partielle/minimale vérifiées avec des fiches fictives hors dépôt). Collecte réelle à relancer via le workflow `data` (Overpass injoignable ici).

## 2026-12-13 — Première collecte réelle (CI)

- Collecte OSM + Overture exécutée dans GitHub Actions : 267 fiches (Douala 96, Yaoundé 171), 0 garde publiée. Chiffres détaillés : `docs/COUVERTURE.md` (généré, exclu de Prettier).
- Le workflow `data` ouvre une branche `data/refresh-AAAAMMJJ-N` bâtie sur la branche par défaut, avec les seuls fichiers de données (le jeton ne peut pas pousser de modification de workflow).
- Publication de l'APK : plus de déplacement du tag `apk-latest` (D-013).

## 2026-12-13 — Fiche détail et estimations de temps

- Fiche détail : sept lignes toujours présentes (adresse, téléphone, horaires, accès fauteuil, site web, services, dernière vérification), « Non renseigné » si absent (D-014). Bouton d'urgence masqué sur la fiche.
- Durées : congestion selon l'heure, détour des rues en ligne droite, temps restant par tronçons, arrivée cohérente avec la durée affichée, « ~ » sur tout mode motorisé (D-015). À calibrer au test terrain.

- Audit global : écrans parcourus en fr/en/sombre (e2e), parcours favoris/recherche/partage/signalement vérifiés, signalement sans e-mail rendu fonctionnel (D-017), double vibration retirée. 22 e2e, 288 tests unitaires.
- Urgences : numéros nationaux avec appel direct ; logo en blanc en fondu sur carte sombre (D-018).
- Nouveau logo « croix au sol » : composant LpLogo, icônes/splash natifs Android et iOS, favicon, manifeste web, store/assets (D-019, docs/LOGO_AUDIT.md).

## 2026-12-24 — Guidage et commandes de carte

- Guidage refait : recentrer, voix, boussole, vue d'ensemble, liste des étapes, compteur, caméra continue (D-023).
- Audit écran par écran : carte, aperçu, fiche, recherche, urgences, réglages et permission corrigés ; gardes, favoris, signalement, mentions, diagnostic et accueil sans commande morte.
- À valider sur téléphone : voix, boussole, fluidité, batterie.
- Calculs de position et d'avancement revus et comparés à une référence (D-024).
- Fausses alertes et fausses localisations traitées, trajet complet comparé à l'écran (D-025). Essai sur la route à faire.

## 2026-12-24 — Notifications

- Notification d'arrivée écran verrouillé (D-026). Compilation native et essai sur téléphone à faire.

## 2026-12-24 — Départ, voix et fluidité

- Voir D-028. Compilation iOS de `GuidanceVoice.swift` et essai sur téléphone à faire.

## 2026-12-24 — Corrections de l'audit (partie A)

- 18 corrections : voir D-029. 245 fiches publiées (Douala 87, Yaoundé 158), 22 en attente. Compilation native et essai sur téléphone à faire.
