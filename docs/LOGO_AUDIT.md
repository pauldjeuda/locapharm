# Audit du logo (remplacement par la « croix au sol »)

Source : `brand/` (fichiers utilisés tels quels, ni redessinés ni recolorés). Prompt d'origine : `docs/PROMPT_REMPLACEMENT_LOGO.md`.

## Inventaire des anciens logos (avant remplacement) et traitement

| Emplacement                                                 | Ancien logo                                       | Traitement                                                                       |
| ----------------------------------------------------------- | ------------------------------------------------- | -------------------------------------------------------------------------------- |
| `public/icons/logo.svg`, `public/icons/logo-dark.svg`       | goutte citron + croix encre                       | supprimés                                                                        |
| `src/app/shared/ui/lp-top-bar.ts`                           | images `icons/logo*.svg` + texte « Locapharm »    | `LpLogo` (horizontal sans titre, symbole avec titre)                             |
| `src/app/features/splash/splash.page.ts`                    | `icons/logo-dark.svg` + titre texte               | `LpLogo` horizontal, version sombre sur fond `#3F5A36`                           |
| `src/index.html`                                            | favicon `icons/logo.svg`                          | `icons/app-icon.svg`, PNG 32, `apple-touch-icon`, manifeste                      |
| `public/favicon.ico`                                        | ancien                                            | régénéré depuis `brand/png/web-512.png`                                          |
| `assets/*.png` (sources Capacitor)                          | générées par `scripts/assets/build-store-art.mjs` | remplacées par `brand/capacitor/*.png` ; script supprimé                         |
| `android/app/src/main/res/mipmap-*`, `drawable*/splash.png` | icônes et splash par défaut/anciens               | régénérés (`capacitor-assets generate --android --ios`)                          |
| `android/.../drawable-v24/ic_launcher_foreground.xml`       | vecteur par défaut de Capacitor                   | supprimé                                                                         |
| `android/.../mipmap-anydpi-v26/ic_launcher*.xml`            | `inset` 16,7 %                                    | retiré (le symbole occupe déjà ~56 % du canevas) ; couche `<monochrome>` ajoutée |
| `android/.../values/styles.xml`                             | splash sans couleur API 31                        | `windowSplashScreenBackground` (`#3F5A36`, `#0F1110` en sombre) + icône          |
| `ios/App/App/Assets.xcassets`                               | AppIcon et Splash par défaut                      | régénérés ; icône 1024 sans transparence (RGB vérifié)                           |
| `store/`                                                    | aucune image (fiches `listing.md` seulement)      | `store/assets/play-icon-512.png` et `play-feature-1024x500.png` ajoutés          |
| `README.md`                                                 | aucun                                             | logo horizontal en tête                                                          |
| Pages légales, à propos, onboarding, états vides            | aucun logo (icônes de sprite uniquement)          | rien à remplacer                                                                 |
| `lh3.googleusercontent.com`, `local_pharmacy`               | absents (déjà bloqués par `check:forbidden`)      | —                                                                                |
| `design/`                                                   | maquettes de référence                            | non modifié (consigne)                                                           |
| GitHub Pages                                                | pas de page publiée par ce dépôt                  | sans objet                                                                       |

## Vérification finale

Recherche après remplacement de `icons/logo`, `logo-dark`, `build-store-art`, `lh3.googleusercontent` dans `src/`, `android/` (hors `build/`), `ios/`, `store/`, `scripts/`, `public/` : aucune occurrence (hors ce fichier).
Captures : `docs/logo/` (splash, en-tête clair, en-tête sur fond sombre, icônes rond / carré arrondi / thématique).
