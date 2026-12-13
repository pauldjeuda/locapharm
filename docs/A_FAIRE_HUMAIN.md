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
