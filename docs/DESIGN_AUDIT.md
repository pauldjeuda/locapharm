# Audit de la maquette (T-002)

Source : `design/` (export Stitch, lecture seule). 17 écrans, chacun avec `screen.png` et `code.html`, plus `locapharm_cameroun/DESIGN.md`. Chaque `screen.png` et `code.html` a été inventorié ; les `screen.png` des écrans de carte, gardes, fiche, sombre, splash, onboarding, localisation, filtres, réglages et favoris ont été relus visuellement, les autres via leur `code.html`.

## Écrans → routes

| Dossier                         | Écran                    | Route           | Version |
| ------------------------------- | ------------------------ | --------------- | ------- |
| splash_screen_locapharm         | Démarrage                | /splash         | R1      |
| onboarding_3_tapes              | Onboarding               | /onboarding     | R1      |
| permission_localisation         | Localisation             | /permission     | R1      |
| carte_des_pharmacies            | Carte (clair)            | /tabs/map       | R1      |
| carte_liste_d_pli_e_85_skeleton | Panneau 85 % / squelette | /tabs/map       | R1      |
| carte_mode_sombre_dark_theme    | Carte (sombre)           | /tabs/map       | R1      |
| filtres_bottom_sheet            | Filtres                  | feuille         | R1      |
| recherche_suggestions           | Recherche                | /search         | R1      |
| d_tail_pharmacie_du_centre      | Fiche                    | /pharmacy/:lpId | R1      |
| pharmacies_de_garde_s_lecteur   | Gardes                   | /tabs/duty      | R1      |
| favoris_gestion_des_officines   | Favoris                  | /tabs/favorites | R1      |
| param_tres_r_glages             | Réglages                 | /tabs/settings  | R1      |
| tats_syst_me_r_seau             | États système            | composants      | R1      |
| signaler_une_erreur             | Signalement              | /report/:lpId   | R1 / R2 |
| aper_u_d_itin_raire_3d          | Aperçu d'itinéraire      | /route/:lpId    | R2      |
| guidage_gps_en_direct           | Navigation               | /navigate/:lpId | R3      |
| cran_d_arriv_e_confirmation     | Arrivée                  | /arrived/:lpId  | R3      |

## Composants repérés

Bouton primaire noir 56 px avec flèche ↗, bouton secondaire sauge, boutons ronds 44 px, badges de statut, puces de filtre 36 px, carte pharmacie (28 px), panneau à crans, barre d'onglets flottante noire en pilule, champ de recherche pilule, curseur de rayon, interrupteur, segments, ligne glissable (favoris), marqueurs (sélectionné lime, garde sauge, ouverte noir, fermée gris), point utilisateur lime avec cône.

## Défauts et corrections (voir PLAN § 3.4)

- CDN Tailwind, Google Fonts (Material Symbols, Inter, Syne), images `lh3.googleusercontent.com` (logo cassé sur 13 écrans) → tout local, logo SVG, sprite d'icônes.
- Noms tronqués par des ellipses (carte, gardes, favoris) → 2 lignes.
- Barre du bas qui déborde (« Réglages » coupé) → 4 onglets, 320–600 dp.
- Boutons de démonstration (« Aperçu : Vue normale / Sans données », « Normal / Refusé », « Avec favoris / État vide », « Interactif ») → supprimés, chaque état devient réel.
- Contenus inventés : « OFFICINE CERTIFIÉE », « RÉPERTOIRE OFFICIEL DU LITTORAL », « validé par l'Ordre Régional », « ONPC », « MINSANTE », « OFFICINES 237 », « Réseau national actif », « 18 ouvertes cette nuit », « Liste officielle mise à jour le 14 novembre », services (paiement mobile, livraison, dépistage), « Trafic fluide », durées (« 6 min », « 14 min ») sans itinéraire, notifications d'astreinte et alertes épidémiques non implémentées → supprimés ou calculés.
- Villes Bafoussam et Garoua → hors périmètre (Douala, Yaoundé).
- Icône « personne » sans compte → bouton Urgences ; « 15 » et « 119 » présentés comme numéros d'urgence → uniquement depuis `emergency.json` vérifié.
- `alert()` (permission_localisation) → composants.
- Contradiction `DESIGN.md` : texte primaire `#5B7A4E` / fond `#E9EAEB` contre jetons `primary #436137` / `background #f7f9ff` → configuration Tailwind de `code.html` reprise à l'identique, jetons nommés ajoutés (`brand.*`, `canvas`, `text.*`).
- `backdrop-blur` sur l'en-tête au-dessus de la carte → retiré (règle § 9.2).
