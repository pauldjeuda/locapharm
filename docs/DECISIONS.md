# Décisions

Format : contexte, choix, conséquence, comment revenir en arrière.

## D-001 Branche de travail unique

- **Contexte** : le plan demande une branche par sprint et une PR vers `main`. L'environnement d'exécution impose de développer sur `claude/compassionate-albattani-l9x596` et interdit de créer une PR sans demande explicite.
- **Choix** : tous les sprints sont commités sur cette branche, un commit conventionnel par tâche ; aucune PR ouverte.
- **Conséquence** : la protection de `main` et le cycle PR/CI sont à faire côté humain (voir A_FAIRE_HUMAIN).
- **Retour arrière** : créer `sprint/N-nom` à partir des commits et ouvrir les PR.

## D-002 Node 24 pour l'outillage

- **Contexte** : la machine d'exécution a Node 22 ; Capacitor CLI 9 exige Node >= 24.
- **Choix** : Node 24 (`.nvmrc`), installé localement depuis nodejs.org pour la session.
- **Conséquence** : CI sur `.nvmrc`. **Retour arrière** : impossible avec Capacitor 9.

## D-003 Choix techniques du cœur métier

- **Horaires** : le paquet `opening_hours` est sous LGPL-3.0, incompatible avec le choix MIT sans précaution ; un analyseur limité (jours, plages, `24/7`, `off`, `PH`) a été écrit et testé. Toute expression non reconnue donne « à confirmer ».
- **Filtre « Ouvertes »** : ouverte OU de garde.
- **Autre rive (Douala)** : déduite du champ `bank` de la pharmacie connue la plus proche ; aucune géométrie du Wouri n'est inventée.
- **Réglages** : `localStorage` (`lp.settings`, `lp.theme`, `lp.filters`, `lp.recent`) pour une lecture synchrone sans flash de thème.
- **Numéros d'urgence** : `emergency.json` est vide faute de source vérifiable ; l'écran affiche « numéros en cours de vérification ».
- **Données embarquées** : 0 pharmacie, car Overpass est bloqué depuis l'environnement d'exécution. Les fiches viendront du workflow `data` (voir A_FAIRE_HUMAIN).
- **Jours fériés** : dates fixes, Vendredi saint et Ascension, `complete:false` ; les fêtes islamiques sont à ajouter par un humain.
- **Ionic 9** : `@ionic/angular` exporte directement les composants autonomes (pas de sous-chemin `/standalone`).
- **Réglages de l'application (Android)** : aucun plugin n'est embarqué ; l'écran de permission refusée affiche les instructions.
