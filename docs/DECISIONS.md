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
