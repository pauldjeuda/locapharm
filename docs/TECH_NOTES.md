# Notes techniques

- **Architecture** : `core/` (logique pure, sans Angular), `shared/` (composants), `features/` (écrans chargés à la demande). Ports et adaptateurs pour la localisation, le HTTP et SQLite.
- **Statut** : `resolveStatus` combine gardes publiées, horaires déclarés et jours fériés ; tout cas douteux donne « à confirmer ».
- **Fuseau** : Africa/Douala = UTC+1 fixe, sans heure d'été (`localParts`).
- **Données** : brut → normalisation → rapprochement (distance < 80 m et similarité ≥ 0,85) → surcharges → validation (schémas ajv) → publication (fichiers nommés par empreinte, manifeste sha256).
- **Synchronisation** : ETag/304, vérification sha256, transaction atomique, deux relances avec temporisation exponentielle.
- **SQLite** : interface `SqlDb`, trois adaptateurs (natif, sql.js pour le web, `node:sqlite` pour les tests).
- **Budgets** : JS initial ≤ 350 Ko compressés, jeu embarqué ≤ 1,5 Mo (`npm run check:budgets`).
- **Thème** : variables CSS `--lp-*` ; classe `html.dark` appliquée avant le premier rendu (`public/theme-init.js`).
- **Carte** : MapLibre GL ; style dérivé en sombre à l'exécution ; `MapStyleProvider` isole le fournisseur de tuiles.
