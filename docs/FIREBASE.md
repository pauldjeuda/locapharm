# Annonce des nouvelles versions avec Firebase

Sans ces réglages, l'application fonctionne normalement : l'option « Nouvelle version » n'apparaît simplement pas.

## 1. Créer le projet (une fois)

1. Ouvrir https://console.firebase.google.com avec un compte Google, puis « Créer un projet ». Nom : Locapharm. **Désactiver Google Analytics** (la politique de confidentialité promet l'absence de pistage).
2. Ajouter une application **Android**. Nom du package, exactement : `cm.locapharm.app`.
3. Télécharger `google-services.json`. Ignorer les étapes suivantes de l'assistant : le code est déjà prêt.
4. Paramètres du projet > Comptes de service > « Générer une nouvelle clé privée ». Un second fichier JSON est téléchargé.

## 2. Les donner à GitHub

Dépôt > Settings > Secrets and variables > Actions > New repository secret :

| Nom du secret              | Contenu à coller                                |
| -------------------------- | ----------------------------------------------- |
| `GOOGLE_SERVICES_JSON`     | tout le texte de `google-services.json`         |
| `FIREBASE_SERVICE_ACCOUNT` | tout le texte de la clé privée (second fichier) |

La clé privée permet d'administrer le projet Firebase : ne jamais l'envoyer par message ni la mettre dans git. Supprimer le fichier du téléphone ou de l'ordinateur une fois le secret enregistré.

## 3. Ce qui se passe ensuite

- Le prochain APK contient la configuration ; l'application propose alors les annonces, à partir du deuxième lancement.
- À chaque APK publié, `android.yml` lance `scripts/ci/notify-update.mjs`, qui écrit aux sujets `maj-android-fr` et `maj-android-en`.
- Le premier APK équipé n'annonce rien à personne : il faut l'avoir installé pour recevoir les suivants.
- iPhone : impossible sans abonnement développeur Apple (notifications à distance).
