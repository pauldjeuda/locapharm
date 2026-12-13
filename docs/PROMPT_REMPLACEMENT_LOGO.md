# Mission : remplacer totalement le logo de Locapharm

Ne pose aucune question. En cas de doute, choisis l'option la plus prudente, note-la dans `docs/DECISIONS.md` et continue.
Le nouveau logo (« croix au sol » : une croix inclinée en relief et un repère de destination) est dans le dossier `brand/`, à côté de ce fichier.
Il remplace tout ancien logo, y compris celui des maquettes. **Utilise les fichiers tels quels : ne les redessine pas, ne les recolore pas, ne les déforme pas.**

## 1. Fichiers fournis

| Fichier                                    | Usage                                            |
| ------------------------------------------ | ------------------------------------------------ |
| `svg/logo-horizontal-light.svg`            | en-têtes et pages sur fond clair                 |
| `svg/logo-horizontal-dark.svg`             | fond sombre ou vert `#3F5A36`                    |
| `svg/mark-on-light.svg`                    | symbole seul, fond clair                         |
| `svg/mark-on-dark.svg`                     | symbole seul, fond `#0F1110`                     |
| `svg/mark-on-green.svg`                    | symbole seul, fond `#3F5A36`                     |
| `svg/mark-mono.svg`                        | une seule couleur (impression, icône thématique) |
| `svg/app-icon.svg`, `app-icon-rounded.svg` | icône carrée et favicon                          |
| `capacitor/*.png`                          | sources de `@capacitor/assets`                   |
| `png/play-icon-512.png`                    | icône de la fiche Play                           |
| `png/play-feature-1024x500.png`            | bannière Play                                    |
| `png/monochrome-432.png`                   | icône thématique Android 13 et plus              |
| `png/web-32/192/512.png`                   | favicon et manifeste web                         |

## 2. Couleurs

Vert profond `#3F5A36`, sauge `#5B7A4E`, citron `#C8F000`, encre `#0F1110`.
Espace libre autour du logo : au moins la largeur du repère divisée par deux. Hauteur minimale : 24 px pour le symbole, 28 px pour la version avec le nom.

## 3. Travail à faire

1. Créer la branche `feat/nouveau-logo`.
2. Inventorier tous les anciens logos et les noter dans `docs/LOGO_AUDIT.md` : recherche de `logo`, images distantes (`lh3.googleusercontent.com`), icônes `local_pharmacy` utilisées comme logo, ressources Android et iOS, favicon, `store/`, pages légales, `README.md`.
3. Copier `brand/` à la racine, et les SVG utilisés par l'application dans `src/assets/brand/`.
4. Créer un composant unique `LpLogo` (`variant: 'horizontal' | 'mark'`), qui choisit la version claire ou sombre selon le thème, avec le texte alternatif « Locapharm ».
5. Remplacer le logo partout : splash, onboarding, en-têtes des onglets, à propos, pages légales, écrans vides qui l'utilisent, `README.md`, GitHub Pages.
6. Icônes et splash natifs :
   - copier `brand/capacitor/*.png` dans `assets/` ;
   - `npx @capacitor/assets generate --android --ios` ;
   - ouvrir le XML d'icône adaptative généré : le symbole doit occuper environ 56 % du canevas. Si le générateur ajoute un `inset` qui le rétrécit une seconde fois, retirer cette double marge ;
   - ajouter la couche `<monochrome>` à partir de `png/monochrome-432.png` ;
   - fond du splash : `#3F5A36` (clair) et `#0F1110` (sombre), y compris l'API splash d'Android 12 ;
   - icône iOS 1024 sans transparence.
7. Web : favicon, `apple-touch-icon`, manifeste.
8. Stores : remplacer l'icône et la bannière dans `store/`, régénérer les captures d'écran.
9. Supprimer les anciens fichiers de logo et les icônes par défaut de Capacitor.
10. Ne pas toucher au dossier `design/` (maquettes de référence).

Si le projet n'est pas encore créé, range `brand/` dans le dépôt et applique ces étapes dès la création de la coquille de l'application.

## 4. Définition de fini

- [ ] Aucun ancien logo dans `src/`, `android/`, `ios/`, `store/` (recherche notée dans `LOGO_AUDIT.md`).
- [ ] Test unitaire de `LpLogo` en clair et en sombre.
- [ ] Captures du splash, de l'en-tête et de l'icône (rond, carré arrondi, thématique) jointes à la PR.
- [ ] Symbole non rogné par les masques Android et iOS.
- [ ] `npm run verify` et la CI sont verts, l'APK de test est produit.
- [ ] Vérification sur un vrai téléphone ajoutée à `docs/A_FAIRE_HUMAIN.md`.
