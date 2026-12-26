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
- **Données embarquées** : 0 pharmacie, car Overpass est bloqué depuis l'environnement d'exécution. Les fiches viendront du workflow `data` (voir A_FAIRE_HUMAIN). _Mise à jour 2026-12-13 : le workflow `data` a tourné ; 267 fiches sont embarquées (voir D-012 et `docs/COUVERTURE.md`)._
- **Jours fériés** : dates fixes, Vendredi saint et Ascension, `complete:false` ; les fêtes islamiques sont à ajouter par un humain.
- **Ionic 9** : `@ionic/angular` exporte directement les composants autonomes (pas de sous-chemin `/standalone`).
- **Réglages de l'application (Android)** : aucun plugin n'est embarqué ; l'écran de permission refusée affiche les instructions.

## D-004 Versions natives imposées par Capacitor 9

- **Contexte** : le gabarit Capacitor 9 fixe `targetSdkVersion = 37` et un déploiement iOS minimal de 16.0, au-dessus des 36 et 15 demandés.
- **Choix** : conserver les valeurs du gabarit (plus strictes, donc conformes aux exigences des boutiques).
- **Conséquence** : les iPhone sous iOS 15 ne sont pas pris en charge ; à rappeler dans la fiche boutique.
- **Sécurité native** : `allowBackup=false`, `usesCleartextTraffic=false`, règles d'extraction vides, localisation approximative et précise déclarées, `queries` limitées à tel, geo, https et mailto.

## D-005 Actions GitHub référencées par étiquette majeure

- **Contexte** : l'accès aux dépôts `actions/*` est refusé depuis l'environnement d'exécution (portée limitée au dépôt Locapharm) ; les SHA ne peuvent pas être vérifiés.
- **Choix** : ne pas inventer de SHA ; utiliser les étiquettes majeures (`@v4`, `@v3`).
- **Conséquence** : épinglage par SHA à faire par un humain (outil `pinact` ou Dependabot), noté dans A_FAIRE_HUMAIN.
- **Retour arrière** : sans objet.

## D-006 Mise à jour intégrée hors boutique

- **Contexte** : l'utilisateur installe l'APK depuis les releases GitHub et veut un bouton « Vérifier la mise à jour » dans Réglages.
- **Choix** : l'application lit la liste des releases GitHub du dépôt, retient les pièces jointes nommées `locapharm-<version>-b<build>.apk` et propose la plus haute dont le numéro de construction dépasse celui installé. Le numéro de construction (versionCode) est le nombre de minutes écoulées depuis 1970, calculé par la CI : strictement croissant sans coordination entre workflows. Deux canaux : `test` (release marquée prerelease, étiquette `apk-latest`) et `stable` (étiquettes `vX.Y.Z`). Un plugin Android natif télécharge avec progression, vérifie le sha256 fourni par GitHub, puis ouvre l'installateur système (confirmation obligatoire de l'utilisateur).
- **Garde-fous** : URL limitée aux téléchargements du dépôt, nom de fichier strict, brouillons ignorés. Hors Android, la fonction répond que la mise à jour intégrée n'est pas disponible.
- **Limite** : exige la même clé de signature d'une version à l'autre (voir A_FAIRE_HUMAIN n° 22). La version déjà installée (build 1) a été signée avec une clé de debug non conservée : une réinstallation est nécessaire une fois.
- **Boutique** : Google Play interdit l'auto-installation d'APK ; ce bouton ne doit pas être livré dans la version Play (à désactiver ou retirer avant publication).

## D-007 Itinéraire interne et guidage en direct (version de test)

- **Contexte** : « Y aller » ouvrait Google Maps ; l'utilisateur veut l'interface dédiée (aperçu, guidage, arrivée) avec le vrai tracé depuis sa position et un suivi en temps réel.
- **Choix** : « Y aller » ouvre `/route/:lpId` (drapeau `flags.route`). Le tracé vient d'OSRM via le service public de FOSSGIS (`routing.openstreetmap.de`, profils à pied et voiture ; la moto est une estimation marquée « ~ », voiture × 0,85). La position vient d'un suivi continu (`watchPosition`) arrêté dès que l'application n'est plus visible (aucune localisation en arrière-plan). Le moteur de guidage est pur et testé (rejet des positions imprécises ou impossibles, accrochage au tracé, détection de sortie de route, recalcul au plus toutes les 10 s, repli au cap après 3 échecs, annonces vocales une seule fois, arrivée à 30 m).
- **Écart au PLAN § 10** : le PLAN interdit le serveur public FOSSGIS en production et prévoit un Worker avec clé ORS. Ce Worker n'existe pas encore (compte Cloudflare et clé requis). Le service public n'est donc utilisé que pour le canal de test ; la position de départ n'est envoyée qu'après consentement affiché (« Votre position de départ est envoyée au service d'itinéraire »). En cas d'échec, une ligne droite est affichée comme telle, avec « Ouvrir dans une autre application ».
- **Avant la boutique** : déployer le Worker, régler `routingEndpoints`, faire la recette terrain à pied et à moto (A_FAIRE_HUMAIN n° 23 et 24).
- **Retour arrière** : mettre `flags.route` à `false` rétablit l'ouverture de l'application externe.
- **Panneau de la liste** : la capture du pointeur à l'appui avalait les clics des boutons enfants ; elle ne démarre plus qu'après 6 px de glissement.

## D-008 « Hors ligne » seulement si la connexion échoue

- **Contexte** : l'utilisateur était connecté mais l'application affichait « hors ligne ». L'adresse des données (GitHub Pages) répondait 404 (Pages non activé) et toute réponse HTTP non 200 était rangée sous `NETWORK`.
- **Choix** : seul un échec de connexion (fetch rejeté, ou réseau coupé selon le système) est « hors ligne ». 404 sur le manifeste = rien de publié : silencieux, données embarquées conservées. Autre réponse HTTP = `SERVER` (bandeau compact « Mise à jour indisponible »).
- **Retour arrière** : sans objet.

## D-009 — « Hors ligne » seulement si le système le confirme ; liste plein écran ; marge système

- Le bandeau « Hors ligne » (données présentes) n'apparaît que si l'erreur est NETWORK **et** que l'appareil se déclare hors ligne (`DataService.deviceOffline`). Un serveur injoignable ou une URL de données absente ne s'affiche plus comme une coupure.
- Le panneau liste fait 100 % de la hauteur du conteneur : le cran « plein » couvre l'écran (en-tête sous la barre d'état).
- `SystemBars.insetsHandling = 'css'` expose `--safe-area-inset-*` ; la barre d'onglets est relevée de `20px + --lp-safe-bottom` pour ne plus coller aux boutons Android. À vérifier sur appareil.
- Aperçu d'itinéraire refait d'après la maquette : feuille compacte (≤ 56 %), chips de mode avec icônes, alternatives, ligne en pointillés lime à liseré blanc, vue inclinée (40°), cadrage à plat puis inclinaison tenant compte de la hauteur mesurée de la feuille.

## D-010 — Téléchargement de mise à jour plus rapide

- Cause : l'APK de test était un build debug non réduit (≈ 26 Mo, 38 Mo de code) téléchargé en une seule connexion.
- Correctifs : build release réduit (R8 + ressources), signé avec la clé de debug quand aucune clé n'est fournie (la mise à jour par-dessus l'installation existante reste possible) ; ABI limitées à arm64-v8a et armeabi-v7a ; téléchargement en 3 à 6 connexions parallèles par plages d'octets, avec reprise d'une plage en cas de coupure et repli sur une seule connexion si le serveur n'accepte pas les plages ; empreinte vérifiée sur le fichier final.
- Non vérifié sans SDK Android ici : le comportement de la version réduite sur appareil (règles de conservation ajoutées pour Capacitor et SQLCipher).

## D-011 — Retours de test sur appareil (distances, repères, panneau)

- Distances affichées (liste, favoris, fiche, gardes, recherche) : toujours depuis la position GPS réelle quand elle est connue (`LocationService.distanceOrigin`), quelle que soit la ville consultée. La ville choisie ne sert qu'à choisir la zone ; choisir la ville où l'on se trouve revient à la position réelle. Sans GPS : centre de la zone choisie.
- « À confirmer » n'est plus affiché (pastille masquée, repère de carte neutre sans « ? »). Le statut reste calculé : seul l'affichage change ; la fiche garde « Horaires inconnus : appelez pour confirmer ».
- Attribution OpenStreetMap/OpenFreeMap : réduite à l'icône ⓘ de la carte (compacte) ; les mentions complètes restent dans Réglages > Mentions légales (obligation ODbL).
- Panneau de la carte : les écouteurs de déplacement n'étaient pas branchés (seul le bouton chevron marchait) ; corrigé. Le menu des calques passe au-dessus du panneau.

## D-012 — Données et règle d'or d'affichage

- Pipeline : nouveaux champs `street` (OSM `addr:street`, Overture `freeform`), `wheelchair`, `website` (URL http(s) seulement), `services` (corrections vérifiées seulement). `landmark` n'est plus jamais généré : il ne vient que des corrections de terrain (`data/overrides`). Les anciennes valeurs « repère » issues d'OSM (en fait des noms de rue) ont été migrées vers `street`.
- Priorité des sources champ par champ : corrections > OpenStreetMap > Overture. La localité Overture n'est jamais prise pour un quartier (elle désigne en général la ville).
- Paires à revoir : `data/review.csv`. Rapport : `docs/COUVERTURE.md` (généré). Collecte quotidienne (workflow `data`), Overture en complément sans bloquer la publication OSM.
- Les listes vides `phones` et `aliases` restent dans le JSON publié (le schéma les exige ; l'application les traite comme absentes). Aucune clé `null` ni chaîne vide.
- Collecte non exécutée depuis l'environnement de développement (Overpass bloqué) : les chiffres de `COUVERTURE.md` portent sur le jeu publié le 13/12/2026 (OSM, 236 fiches).
- Affichage : `toPharmacyView` (fonction pure) décide de ce qui est visible. Distance masquée sans position connue (tri par nom, sans option « distance ») ; « À confirmer », « Non renseigné », durées à pied estimées, bandeaux « numéro non disponible » supprimés ; bouton d'appel retiré sans numéro valide ; section horaires seulement si les horaires existent ; puces et filtres seulement s'ils ont au moins une fiche dans la ville ; villes proposées = villes publiées ; écran Gardes = message unique quand aucune garde n'est active.

- CI : le test de performance `select.spec.ts` garde 16 ms en local et 40 ms sur les exécuteurs partagés (CI=true), mesuré à 16,9 ms sur un runner sans changement du code concerné.

## D-013 — Publication de l'APK sans déplacer le tag

`gh release edit --target` déplaçait le tag `apk-latest` ; GitHub refuse (403) ce déplacement quand les commits traversés modifient `.github/workflows/*` (le jeton du workflow n'a pas le droit `workflows`). Le tag n'a aucun rôle pour la mise à jour (l'application lit les pièces jointes) : l'édition ne touche plus à la cible.

## D-014 — Fiche détail : lignes d'information toujours présentes

Demande explicite de l'utilisateur (retour terrain : fiches « trop vides ») : la fiche affiche toujours la liste des informations attendues (adresse, téléphone, horaires, accès fauteuil, site web, services, dernière vérification) ; une information absente montre « Non renseigné » en gris italique. Cela remplace la règle d'or D-012 **pour la fiche détail uniquement** ; carte, listes, favoris et gardes gardent la règle (rien d'affiché si absent). Aucune valeur n'est inventée ni déduite : « Non renseigné » dit seulement que la donnée n'existe pas. Le bouton d'appel (barre du bas) n'apparaît toujours qu'avec un numéro valide.

D-014 (suite) : sur la fiche, le bouton vert de la barre du haut (numéros d'urgence) est masqué : il se lisait comme « appeler cette pharmacie » alors que le numéro peut être « Non renseigné ». Les urgences restent accessibles depuis les onglets.

## D-015 — Estimation des durées (src/app/core/nav/estimate.ts)

Le service de routage public donne des durées « route libre ». À Douala et Yaoundé, les trajets motorisés sont nettement plus longs : on applique un coefficient moyen selon l'heure locale (UTC+1) : pointes 6 h 30–9 h 30 et 16 h–19 h 30 ×1,7 ; journée ×1,35 ; nuit 21 h–5 h ×1,05. Moto = 0,85 × la voiture à vide, et elle ne subit que 40 % de la congestion. La marche n'est jamais corrigée (profil piéton OSRM ≈ 5 km/h). Ce sont des ordres de grandeur, pas des mesures : toute durée motorisée est affichée avec « ~ » et « estimée » ; à affiner avec les mesures du test terrain (A_FAIRE n°24). Sans itinéraire joignable, la ligne droite est allongée du détour moyen des rues (×1,35) avant d'appliquer vitesse et circulation. Pendant le guidage, le temps restant est la somme des durées des tronçons restants (plutôt qu'un simple prorata de la distance), et l'heure d'arrivée utilise le même arrondi que la durée affichée.

## D-016 — Réglages : tout ce qui est annoncé fonctionne

Audit de la page Réglages (retour utilisateur). Corrigé :

- **Retour haptique** : le réglage n'était branché à rien. Un écouteur global (`core/system/haptics.ts`) déclenche une légère vibration native à chaque toucher d'un élément interactif actif (bouton, onglet, interrupteur, choix). Sans effet sur le web.
- **Mode économie** : seul « Activé » agissait, et seulement sur la carte principale. `EcoService` : « Automatique » = animations réduites demandées par l'appareil, économiseur de données, ou batterie à 20 % ou moins hors charge ; appliqué à la carte, à l'aperçu d'itinéraire et au guidage. Réglages indique l'état courant en mode automatique.
- **Rayon par défaut** : le filtre mémorisé de la carte l'écrasait. Le réglage s'applique désormais tout de suite aux filtres.
- **Ville par défaut** : ignorée si une ville avait été choisie à la main. Elle change maintenant la ville de la carte ; « Auto » revient à la position réelle.
- **Contact et Signaler un bug** : lignes affichées seulement si `CONTACT_EMAIL` est configuré (sinon un message d'erreur seul). Même règle dans la politique de confidentialité : éditeur et contact n'apparaissent que s'ils existent, et la section « Vos droits » (qui cite le contact) est masquée sans contact. Elle affichait aussi un paramètre vide même avec un contact.
- **Mise à jour** : la carte « Vérifier la mise à jour » n'est affichée que sur Android (installation d'APK).
- **Version des données** : ligne masquée quand elle est inconnue (plus de « - »).

## D-017 — Signalement sans adresse de contact : note OpenStreetMap anonyme

Sans `CONTACT_EMAIL`, le bouton « Envoyer » du signalement était inerte. Désormais : le texte est copié dans le presse-papiers et la page publique « nouvelle note » d'OpenStreetMap s'ouvre sur les coordonnées de la fiche (note anonyme, sans compte). Avec `CONTACT_EMAIL`, le courriel reste utilisé. Ajout de `e2e/audit.spec.ts` (15 écrans × fr/en/sombre : aucune clé brute, aucun `undefined/NaN`) et `e2e/flows.spec.ts` (favoris, recherche, partage, signalement, filtre). Constat : un rechargement direct d'une URL profonde sur le web saute l'écran de démarrage (données non chargées) ; sans effet sur mobile (démarrage toujours par `/`), les tests repartent donc de `/`.

## D-018 — Numéros d'urgence nationaux embarqués (demande explicite du propriétaire)

Le propriétaire a demandé d'afficher les numéros d'urgence du Cameroun avec appel direct. Liste fixe embarquée (`core/emergency/numbers.ts`) : 112 urgence générale, 119 SAMU, 117 police secours, 113 gendarmerie, 118 sapeurs-pompiers. Ce sont des numéros courts publics, mais je n'ai pas pu les recouper auprès d'une source officielle depuis ce conteneur (réseau restreint) : ils sont donc à vérifier (voir A_FAIRE_HUMAIN). Les numéros éventuellement publiés dans `emergency.json` (avec source et date) s'ajoutent s'ils diffèrent. Aucun contact local (hôpital, pharmacie) n'est inventé. Le mot « Locapharm » de la barre du haut passe en blanc en fondu de 500 ms quand le plan de la carte est sombre (le logo en fait de même).

## D-019 — Nouveau logo « croix au sol »

Les consignes système imposent de ne développer que sur la branche `claude/compassionate-albattani-l9x596` et de ne pas ouvrir de PR sans demande : la branche `feat/nouveau-logo` du prompt n'est donc pas créée, le travail est un commit conventionnel sur la branche de session. Composant unique `LpLogo` (horizontal ou symbole ; clair/sombre en fondu de 500 ms, option `onDark` pour la carte sombre). Aucune marge supplémentaire sur l'icône adaptative (le PNG fourni place déjà le symbole à ~56 %). Splash natif : `#3F5A36` en clair, `#0F1110` en sombre, y compris API 31+. Captures d'écran des stores non régénérées (aucune capture n'existe dans `store/`) : à faire sur téléphone.

## D-020 — Détection de l'arrivée

L'écran « Vous êtes arrivé » ne s'affichait pas. Cause principale probable sur Android : `interval` n'était pas fourni au plugin de localisation, qui reprend alors `timeout` (une position toutes les 15 s), alors que l'arrivée exige deux positions à 30 m ou moins. Désormais : une position par seconde pendant le guidage, toutes les 5 s ailleurs (batterie). L'arrivée est aussi reconnue quand le récepteur se tait 4 s après une position dans la zone, quand l'utilisateur est devant la pharmacie par un autre chemin que le tracé, et quand la longueur annoncée par le service diffère de celle du tracé. Le rayon reste de 30 m (50 m si précision faible, PLAN § 10.2). À moins de 150 m, le bouton « Je suis arrivé » permet de confirmer soi-même. Le retour du téléphone arrête le guidage. Au cap (réseau perdu), un recalcul est retenté toutes les 30 s. À valider sur téléphone.

## D-021 — IPA non signé pour tester sur iPhone sans Mac

Le propriétaire n'a ni Mac ni Xcode. Le workflow `ios-ipa` compile sur un Mac de GitHub (`macos-26-intel`, Capacitor 9 exige Xcode 26) et produit un IPA **non signé**, téléchargeable dans l'onglet Actions. La signature se fait sur le PC du testeur avec son propre identifiant Apple (Sideloadly) : aucun secret Apple dans le dépôt. Limites d'un compte gratuit : 7 jours, puis réinstallation. Pour l'App Store ou TestFlight, le compte Apple Developer reste nécessaire.

## D-022 — Pipelines fiables

Causes des échecs et corrections : (1) les Mac arm64 de GitHub étaient saturés, tâches annulées : passage à `macos-26-intel` ; (2) le contrôle des messages de commit échouait sur toute PR, faute d'historique : `fetch-depth: 0` ; (3) la collecte OpenStreetMap dépendait d'un serveur souvent en 502 et d'un secours qui renvoyait toujours du XML : trois serveurs, contrôle de complétude et de fraîcheur. Une panne passagère des serveurs publics donne un avertissement ; l'échec est réservé à plus de 7 jours sans collecte. Les actions GitHub sont passées aux versions Node 24. Les branches `fix/**` sont compilées, sans publier d'APK ni de données.

## D-023 — Interface de guidage refaite, commandes de carte réparées

- **Recentrer (guidage)** : l'effet qui changeait de mode lisait aussi la position ; chaque position GPS relançait le suivi. La carte suit désormais image par image (`SmoothPose`), s'arrête dès que le doigt se pose, et reste libre jusqu'à « Recentrer ». En roulant (plus de 2 m/s), elle revient seule après 10 s (5 s auparavant, PLAN § 10.2).
- **Voix** : le WebView d'Android n'a pas de synthèse vocale. Voix du téléphone via `@capacitor-community/text-to-speech` ; réglage conservé ; message si aucune voix n'est installée.
- **Boussole iOS** : autorisation demandée au démarrage du trajet (exigée par iOS à la suite d'un geste).
- **Carte principale** : « Ma position » agit même sans avoir bougé, et explique un refus ; la carte n'est plus recentrée pendant l'exploration ; une pharmacie touchée apparaît en tête du panneau ; « Voir sur la carte » la sélectionne.
- **Micro** : masqué dans l'application installée (absent du WebView Android ; sur iOS, sans autorisation micro déclarée, l'accès fermerait l'application). Le micro du clavier reste disponible.
- **Réglages système** : ouverts par un petit plugin natif sur Android (`AppSettingsPlugin`).
- **Crédits de carte** : toujours dans la partie visible de la carte (ils étaient cachés par les panneaux).
- Code et dessins d'origine Locapharm : aucun élément de Google Maps n'est repris.
- À valider sur téléphone : voix, boussole, fluidité, consommation.

## D-024 — Exactitude des positions et de l'avancement

- **Distances** : ellipsoïde WGS84 (celui du GPS) au lieu d'une sphère, qui se trompait de 0,56 % du nord au sud. Un seul calcul pour tous les écrans ; valeurs comparées à GeographicLib.
- **Accrochage** (`route-matcher.ts`) : le point du tracé le plus proche ne suffit pas quand l'itinéraire repasse au même endroit (erreurs mesurées jusqu'à 1 km, définitives). On tient compte de la distance réellement parcourue et du sens de déplacement.
- **Avancement** (`progress-filter.ts`) : vitesse GPS et position combinées selon la précision annoncée.
- **Recul** : l'ancienne règle « pas de recul de plus de 30 m » (PLAN § 10.2) figeait un avancement faux. Un recul réel est suivi ; au-delà de 30 m à contresens, l'itinéraire est recalculé.
- **Silence du GPS** : prolongé 10 s au plus, jamais au-delà du prochain virage (prévu au PLAN, absent du code).
- **Longueur** : celle du tracé partout ; virages placés sur le bon passage d'un carrefour emprunté deux fois.
- **Direction** : `course` et non `heading` (boussole du téléphone depuis le plugin de localisation 8) ; valeurs négatives d'iOS écartées ; boussole juste téléphone incliné ou en paysage.
- **Voix** : distance réelle annoncée, plus le seuil (« dans 400 m » à 200 m du virage).
- **Destination** envoyée au service d'itinéraire sans arrondi (adresse publique). Le départ reste arrondi à environ 11 m (vie privée).
- **Limite** : la précision finale est celle du GPS du téléphone et de la carte OpenStreetMap. À valider sur la route.
- **Seconde passe** (1 350 trajets aléatoires, GPS à dérive lente, arrêts, coupures) : un virage passé ne revient plus ; avancement presque immobile à l'arrêt ; en véhicule, s'arrêter près de la pharmacie alors qu'il reste plus de 200 m de trajet ne conclut plus à l'arrivée. L'erreur restante est celle du GPS.

## D-025 — Fausses alertes et fausses localisations

- **Localisations** (`position-filter.ts`) : une position grossière (antenne-relais, Wi-Fi), plus ancienne, impossible à atteindre ou « 0, 0 » ne remplace plus une bonne position récente. Au-delà de 100 m d'incertitude, la carte et l'aperçu l'annoncent.
- **Rebonds du signal** (`jump-guard.ts`) : un saut que la vitesse n'explique pas est ignoré 15 s au plus, avec « GPS faible ». Simulation (600 trajets par cas) : fausses sorties de route de 460 à 0 à pied, de 55 à 0 en voiture.
- **Mauvaise rue** (`leaving-watch.ts`) : détectée quand l'écart grandit aussi vite que l'on avance, en 3 s environ en véhicule (10 s avant). La flèche quitte alors le tracé pour la position réelle. Complète la règle des 40 m et 5 s du PLAN § 10.2.
- **Vitesse** : seule une vitesse mesurée par le récepteur fait avancer la flèche entre deux positions.
- **Consignes** : « continue » et « new name » avec un vrai virage donnent un virage ; sortie de rond-point et petit rond-point distingués ; « première sortie ».
- **Aperçu** : recalculé si l'on s'est déplacé de plus de 80 m ; 4 s laissées au GPS si la première position est grossière.
- `e2e/full-trip.spec.ts` compare chaque valeur affichée à une valeur calculée à part, tous les 40 m d'un trajet.

## D-026 — Une seule notification : l'arrivée

- **Choix de Laurentt** : l'arrivée seulement. L'annonce des nouvelles versions par Firebase a été essayée puis retirée avant toute publication ; la mise à jour reste manuelle (Réglages > Vérifier la mise à jour).
- **Arrivée** : créée par le téléphone (`@capacitor/local-notifications`), sans internet. Affichée seulement si l'application n'est pas à l'écran ; sinon l'écran d'arrivée suffit.
- **Exception au PLAN § 10.2 et § 13** (« pas de localisation en arrière-plan ») : sans suivi écran verrouillé, cette notification ne partirait jamais. Le suivi continue donc **uniquement pendant un guidage, et seulement si l'utilisateur a accepté** ; Android affiche une notification permanente, iOS une pastille. L'autorisation « Toujours » n'est pas demandée. Service absent ou refusé : comportement précédent.
- Politique de confidentialité mise à jour, y compris l'envoi du point de départ au service d'itinéraire, qui n'y figurait pas.
- `useLegacyBridge` (Android) : demandé par le plugin de suivi pour ne pas s'arrêter après 5 min.
- À valider sur téléphone : arrivée écran verrouillé, batterie, téléphones qui coupent les services (Tecno, Infinix, Xiaomi).

## D-027 — APK et IPA dans la même release

À chaque fusion dans la branche par défaut, `apk-latest` reçoit l'APK (`android.yml`) et `Locapharm-iPhone.ipa` (`ios-ipa.yml`), toujours non signé : la signature se fait avec 3uTools ou Sideloadly.

## D-028 — Départ, voix et mouvement du repère

- **Mouvement** (`smooth-pose.ts`) : relier les positions une à une arrêtait le repère à chaque retard du GPS, et le repère était arrondi au pixel. Il a maintenant une vitesse propre, corrigée en douceur ; le cap suit la rue à chaque image ; zoom continu. Simulation sur les mêmes trajets : à-coups divisés par 5 à 14 environ, écart à la position réelle inchangé. Le mode économie (batterie faible, « Réduire les animations ») ne fige plus le repère pendant un guidage.
- **Départ** : tant que le tracé n'est pas rejoint, la position réelle est affichée, reliée au tracé par des pointillés, sans « hors itinéraire ». Avant, elle était aimantée sur la rue. Aperçu : une position par seconde, 3 s laissées à une position ancienne ou floue, recalcul dès 20 m d'écart, y compris au moment de démarrer.
- **Voix** : première phrase complète (rue à suivre ou à rejoindre, puis premier virage), non coupée par une annonce voisine. iPhone : `GuidanceVoice.swift`, session audio de navigation (mode silencieux, écran verrouillé, musique baissée), d'où le mode d'arrière-plan `audio`. Android : nouveaux essais tant que le moteur vocal démarre.
- Le départ reste arrondi à 11 m pour le service d'itinéraire (vie privée) ; l'affichage utilise la position exacte.
- À valider sur téléphone : voix en mode silencieux et écran verrouillé, fluidité ressentie.

## D-029 — Préparation des boutiques (corrections de l'audit du 24 décembre 2026)

- **Lieux suspects** (`data/quarantine.yml`, `scripts/data/lib/quarantine.mjs`) : 22 fiches sur 267 ne sont plus publiées, sans être supprimées (`data/held.json`). Règles automatiques : parapharmacie ou vétérinaire ; nom sans « pharmacie » connu d'Overture seul ; même point exact qu'une autre fiche. Liste à valider : `docs/LIEUX_A_VERIFIER.md`. 24 noms ambigus et 8 doublons possibles restent publiés, à confirmer.
- **Fiches à jour** : une nouvelle version de l'application installe ses fiches si elles sont plus récentes que celles du téléphone ; un serveur plus ancien ne les remplace plus.
- **Date des données** : date du relevé des fiches, au lieu de la dernière connexion au serveur.
- **Position** : approximative à l'accueil et sur la carte (Android 12 et plus), précise au moment de « Y aller » ou à la demande. Contrepartie : tant que la position est approximative, l'ordre des pharmacies l'est aussi ; la carte le dit et propose la position précise. Cible Android 36 : à partir de 37, Google impose son bouton de localisation, encore expérimental.
- **Accord d'itinéraire** (`routing-consent.ts`) : le service est nommé, l'accord vaut pour lui seul et se retire dans Réglages. Sans accord, `RoutingService` n'envoie rien. L'accord donné avant cette version est redemandé.
- **Gardes** : onglet, textes et promesses masqués tant qu'aucune garde autorisée n'est publiée ; tout revient seul avec la première.
- **Filtres d'horaires** : proposés quand la moitié des fiches de la ville ont des horaires lisibles.
- **Fiche** (révise D-014) : adresse, téléphone et horaires toujours affichés, « Non renseigné » compris ; les autres lignes seulement si elles sont remplies. Source et date du relevé en bas.
- **Deux versions Android** : `play` (aucune installation d'APK, contrôlée par `check-play-manifest.sh`) et `github` (mise à jour intégrée). Même identifiant, signatures différentes si Google gère la clé : passer de l'une à l'autre demande de désinstaller.
- **iPhone** : `PrivacyInfo.xcprivacy`, version limitée à l'iPhone.
- **Arrêt à distance** (`data/app.json`, `features.service.ts`) : `route`, `navigation`, `voice`, `duty`, `update`. Message et version minimale affichés. **Sans effet tant que GitHub Pages n'est pas activé** (A_FAIRE n° 19 et 25).
- Non vérifié ici : compilation Android et iOS (GitHub seulement), demandes d'autorisation sur un vrai téléphone.

## D-030 — Une voix plus humaine

- **Voix** : femme d'abord, puis la plus naturelle installée. iPhone : premium, améliorée, puis d'origine ; les voix Siri sont réservées à Apple et la voix d'origine reste mécanique : Réglages l'explique et permet d'écouter. Android : voix de femme de Google installées (identifiants de la liste Readium Speech), sinon celle du téléphone. Jamais de voix « réseau », qui enverrait les noms de rues à un serveur.
- **Phrases** (`speech.ts`, `street-name.ts`) : « dans la rue Joss » et non « sur Rue Joss », futur de loin et impératif de près, deux virages rapprochés dans la même phrase, confirmation après un virage suivi d'une longue portion.
- **Moment** (`announcer.ts`) : en véhicule, les distances suivent la vitesse (remplace 400, 150 et 30 m du PLAN § 10.2) ; 30 m ne laissaient que 2 s à 50 km/h. Jamais deux phrases à moins de 4 s.
- À valider sur la route : ton et moment.

## D-031 — Notifications Firebase, Android d'abord

- **Demande de Laurentt** (26 décembre 2026), qui remplace le retrait de Firebase décidé dans D-026. Projet Firebase `locapharm-f70d5`, forfait gratuit, sans Google Analytics ni Gemini.
- **Deux notifications envoyées** depuis la console (Messaging), par thème : `infos-fr` / `infos-en` (information importante) et `version-android` (nouvel APK, version GitHub seulement). L'arrivée reste créée par le téléphone.
- **Accord d'abord** : coupées par défaut, proposées une seule fois à la deuxième ouverture. Aucune inscription chez Google avant l'accord (`firebase_messaging_auto_init_enabled` à faux).
- **Toucher une notification** n'ouvre que des écrans connus : la donnée `kind` vaut `version` ou `info`, jamais un lien.
- **iPhone** : rien pour l'instant, Apple exige un compte développeur payant pour les notifications envoyées.
- **Écartées** : gardes et changement d'un favori (données manquantes), publicité et relances.

## D-032 — Le logo dans les notifications Android

- Petite icône en silhouette du logo (Android n'accepte qu'une couleur) et logo complet à droite du texte, tirés de `brand/svg/app-icon.svg` par `scripts/brand-notification.py`.
- Application fermée, Firebase affiche les notifications sans logo : `PushMessagingService` les dessine avant lui. Si ses champs internes changent, l'affichage standard reprend.

## D-033 — Audit complet du 26 décembre 2026

- **iPhone avant iOS 17.4** : aucun itinéraire ne se calculait (`AbortSignal.any` absent). Annulation et délai de 10 s sont réunis à la main dans `RoutingService`.
- **iOS 16.0 à 16.3** : le code de la carte contenait une syntaxe illisible pour eux. `.browserslistrc` fixe la cible de compilation sur les versions réellement acceptées. Angular ne garantit plus ces versions : à valider sur un vrai iPhone.
- **GPS** : aperçu d'itinéraire quitté pendant la recherche de position, le suivi démarrait quand même et ne s'arrêtait plus.
- **Ville consultée** : une localisation automatique ne la remplace plus ; seuls « Ma position » et l'autorisation accordée y ramènent.
- **Base locale** : reconstruite, elle garde les favoris ; inaccessible, l'application propose « Réessayer » au lieu de charger sans fin.
- **Relevés de données automatiques** : laissés dans leurs branches `data/refresh-*`. Celui du 25 décembre ajoute 6 fiches connues d'Overture seul, dont un doublon probable (Pharmacie des Hôpitaux) : à relire avant publication.
