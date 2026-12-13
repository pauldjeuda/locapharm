# Runbook d'exploitation

## Corriger un numéro ou retirer une pharmacie

1. Ajouter une entrée dans `data/overrides/*.yml` (l'identifiant `lpId` doit être entre guillemets).
2. `node scripts/data/run.mjs --embed` puis `npm run data:validate`.
3. Ouvrir une PR ; la CI exécute `npm run verify`. À la fusion, le jeu est publié.

## Le jeu publié est cassé

Rétablir la version précédente de `data/published/` (`git revert`), republier. Les applications gardent leur dernier jeu valide tant que le nouveau ne passe pas la vérification d'empreinte.

## Forcer la mise à jour des anciennes versions

Dans le manifeste, `app.minSupported` : l'application affiche « mise à jour disponible » ; l'appel n'est jamais bloqué.

## Désactiver une fonctionnalité à distance

`app.disabled` du manifeste liste les drapeaux coupés.

## Publier un message d'information

`app.notice` (`fr` et `en`) du manifeste.

## Ajouter des gardes

Uniquement avec un accord écrit : renseigner `source.authorization` (référence de l'accord). Sans lui, la validation échoue.

## Incident de confidentialité

Voir docs/CONFORMITE.md ; contacter l'éditeur à l'adresse de `CONTACT_EMAIL`.
