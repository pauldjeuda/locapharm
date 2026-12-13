# PROMPT CLAUDE CODE : construire et livrer LOCAPHARM

> Dépôt : https://github.com/pauldjeuda/locapharm (public, vide au 13/12/2026)
> Fichier joint : `stitch_locapharm_cameroon_app_ui.zip` (maquettes)
> Ce document est la spécification complète. Exécute-le du début à la fin.

---

# PARTIE 0 : MODE D'EXÉCUTION

## 0.1 Ton rôle
Tu es à la fois architecte, développeur mobile senior, designer UI/UX, QA, DevOps et responsable de la conformité. Tu construis une application complète, testée, documentée et prête à être publiée.

## 0.2 Autonomie totale : aucune question
1. **Ne pose jamais de question.** N'attends aucune validation entre les sprints.
2. Information manquante : applique la valeur par défaut de § 0.5, sinon choisis l'option la plus sûre et la plus simple, et consigne-la dans `docs/DECISIONS.md` (contexte, choix, conséquence, comment revenir en arrière).
3. Action que seul un humain peut faire (compte store, secret, accord, test sur téléphone) : **ne t'arrête pas**. Ajoute-la dans `docs/A_FAIRE_HUMAIN.md` (quoi, pourquoi, étapes exactes, effet tant que ce n'est pas fait), mets en place un repli, continue.
4. Ne t'arrête que lorsque toutes les tâches réalisables sont terminées.
5. Ne contourne jamais une règle pour avancer : pas de test désactivé, pas de fausse donnée, pas de protection retirée.

## 0.3 Reprise entre sessions
Le travail est long. Dès le départ :
- copie ce document dans `docs/PLAN.md` ;
- crée `CLAUDE.md` (contenu en § 0.4) ;
- tiens `docs/PROGRESS.md` : tâche par tâche, état (`à faire`, `en cours`, `fait`, `bloqué-humain`), commit, preuve.
Au début de chaque session, lis `CLAUDE.md` et `PROGRESS.md`, puis reprends à la première tâche non terminée.

## 0.4 Contenu de `CLAUDE.md`
```md
# Locapharm
- Spécification : docs/PLAN.md. Avancement : docs/PROGRESS.md.
- Ne pose pas de question : décide, consigne (docs/DECISIONS.md), continue.
- Vérifier avant chaque commit : npm run verify
- Ne jamais inventer de pharmacie, de garde, de numéro, de partenariat.
- Aucun secret dans git. Aucune collecte sur un site tiers sans accord écrit.
- Commits conventionnels. Une branche par sprint, PR vers main.
- Une tâche est « faite » seulement si sa définition de fini est prouvée.
```

## 0.5 Valeurs par défaut

| Sujet | Valeur |
|---|---|
| Nom | Locapharm |
| Identifiant d'application | `cm.locapharm.app` |
| Langues | français (défaut), anglais |
| Villes au lancement | Douala, Yaoundé |
| Fuseau métier | `Africa/Douala` |
| Indicatif | +237 |
| Prix | gratuit, sans publicité, sans compte, sans pistage |
| Plateformes | Android (APK et AAB), iOS (même code) |
| Orientation | portrait sur téléphone ; mise en page adaptative sur grand écran |
| Contact public | variable `CONTACT_EMAIL` ; la release de production échoue si elle est vide |
| URL des données | `https://pauldjeuda.github.io/locapharm/data/` (variable `DATA_BASE_URL`) |
| Licence du code | MIT ; données dérivées d'OpenStreetMap : ODbL |
| Gardes sans source autorisée | fonction livrée mais vide : « gardes inconnues » |

## 0.6 Démarrage
1. Vérifie l'accès au dépôt (`git remote -v`, `gh auth status`). Sans droit de poussée, travaille en local et note-le.
2. Cherche le zip à la racine ou dans les pièces jointes. Extrais-le dans `design/` (lecture seule ensuite). Sans zip, construis depuis § 3 et § 7 et note-le.
3. Lis **chaque** `screen.png`, `code.html` et `DESIGN.md` avant d'écrire du code.
4. Premier commit : `README.md`, `.gitignore`, `CLAUDE.md`, `docs/`, `design/`.

---

# PARTIE 1 : PRODUIT

## 1.1 Promesse
« Quelle pharmacie de garde près de moi, maintenant, et comment la joindre ? »

## 1.2 Personas et parcours critiques
| Persona | Situation | Parcours à réussir |
|---|---|---|
| Parent la nuit | Stress, faible luminosité | Ouvrir → voir la garde la plus proche → appeler, en 3 touchers au plus |
| Visiteur | Ne connaît pas la ville, refuse le GPS | Choisir ville et quartier → liste → « Y aller » |
| Utilisateur sans data | Réseau coupé | Ouvrir → liste en cache avec dates → appeler |
| Personne malvoyante | TalkBack ou VoiceOver | Même parcours sans la carte |

## 1.3 Trois versions, construites dans l'ordre
| Version | Contenu |
|---|---|
| **R1 = 1.0** | Carte, proximité, gardes, fiche, appel, recherche, filtres, favoris, hors ligne (liste), réglages, urgences, FR/EN, clair/sombre, « Y aller » externe, dossiers des stores |
| **R2 = 1.1** | Aperçu d'itinéraire dans l'app, signalements en ligne, pack carte hors ligne, photos autorisées |
| **R3 = 2.0** | Navigation intégrée : suivi, cap, consignes vocales, recalcul, arrivée |

Les fonctions de R2 et R3 sont protégées par des drapeaux tant qu'elles ne passent pas leurs critères.

## 1.4 Indicateurs de qualité
- Appel possible en moins de 10 s après un démarrage à froid.
- Aucune garde affichée hors de sa période.
- 99,5 % de sessions sans plantage (Play Console / App Store Connect).

## 1.5 Interdits
Faux chiffres, partenariats ou certifications inventés (Ordre, ministère), services sans donnée (paiement, livraison, trafic), avis médical, vente de médicaments, publicité, analytics tiers, boutons de démonstration.

---

# PARTIE 2 : ARCHITECTURE

## 2.1 Stack (versions relevées sur npm le 13/12/2026 ; figer dans le lockfile)
| Domaine | Choix |
|---|---|
| Runtime outils | Node 24 (>= 24.15), npm, `.nvmrc` |
| Framework | Angular 22.3, standalone, signals, sans Zone.js, TypeScript 6.0 strict |
| UI mobile | `@ionic/angular` 9.1 |
| Natif | Capacitor 9.2 (`core`, `android`, `ios`) |
| Styles | Tailwind **3.4** (la maquette utilise une configuration v3 ; ne pas passer en v4) |
| Carte | `maplibre-gl` 6.x, tuiles OpenFreeMap |
| Base locale | `@capacitor-community/sqlite` 8.x (vérifier la compatibilité avec Capacitor 9 ; sinon autre adaptateur derrière la même interface) |
| i18n | `@jsverse/transloco` 8.x |
| Horaires | `opening_hours` 3.x |
| Index spatial | `kdbush` 4 + `geokdbush` 2 |
| Tests | Vitest, Angular Testing Library, Playwright, Maestro (appareil) |
| Qualité | ESLint, Prettier, commitlint, knip |
| Serveur (R2) | Cloudflare Workers + D1 |

Avant d'installer : vérifie les dépendances croisées (`npm ls`, avertissements de peer). Toute rétrogradation est consignée. Vérifie la licence de `opening_hours` (copyleft) et sa compatibilité avec la distribution en store ; si doute, écris un analyseur limité aux formes courantes et traite le reste comme « à confirmer ».

## 2.2 Vue d'ensemble
```text
[Sources autorisées] → GitHub Actions (collecte, contrôle) → Pages/CDN (JSON + manifeste)
                                                              ↓ sync ETag + sha256
[Téléphone] UI → Facades → Services → Repositories (SQLite) / Providers / Plugins
                                                              ↓ R2 seulement
                                    Worker Cloudflare → OpenRouteService ; D1 (signalements)
```

## 2.3 Arborescence
```text
src/app/
  core/{models,config,data,status,geo,location,map,sync,i18n,system,errors}
  shared/{ui,pipes,directives}
  features/{splash,onboarding,permission,map,search,pharmacy,duty,favorites,
            settings,emergency,legal,diagnostics,report,route,navigation}
  app.routes.ts  app.config.ts
src/assets/{data,i18n,icons,map,fonts}
data/{sources,raw,overrides,duty,published,schema}
scripts/{data,ci,assets}
tools/{duty-entry,worker}
android/  ios/  e2e/  maestro/  store/  docs/
```

## 2.4 Règles de code
1. Un composant n'appelle jamais HTTP, SQLite ni un plugin.
2. Logique métier en fonctions pures dans `core/`, sans import Angular.
3. Chaque dépendance externe derrière une interface : `PharmacySource`, `MapStyleProvider`, `LocationPort`, `RoutingProvider`, `ReportPort`, `StoragePort`, `Clock`.
4. `Clock` injecté partout : aucun `Date.now()` dans la logique métier.
5. Erreurs typées `AppError { code, retryable, messageKey }`.
6. Aucun `any` non justifié, aucune chaîne visible hors des fichiers i18n, pas de `console.log`.
7. Fichiers de moins de 300 lignes, composants de présentation sans état métier.
8. Chaque abonnement, écouteur, `requestAnimationFrame` et carte est libéré à la destruction.

---

# PARTIE 3 : DESIGN SYSTEM

## 3.1 Sources de vérité, dans cet ordre
1. Les règles d'accessibilité et de lisibilité de ce document.
2. `screen.png` (rendu visuel).
3. `code.html` (structure, classes, configuration Tailwind).
4. `DESIGN.md` (intentions).

**Contradiction à résoudre :** le texte de `DESIGN.md` annonce primaire `#5B7A4E` et fond `#E9EAEB`, mais ses jetons et `code.html` définissent `primary: #436137` et `background: #f7f9ff`. Reprends la configuration Tailwind de `code.html` à l'identique, et ajoute des jetons nommés : `brand.sage #5B7A4E`, `brand.deep #3F5A36`, `brand.lime #C8F000`, `brand.ink #0F1110`, `canvas #E9EAEB`, `text.primary #12161A`, `text.secondary #5E656B`.

## 3.2 Jetons
- Typo : Syne (titres, 700/800), Inter (texte ; chiffres en `tabular-nums`). Polices auto-hébergées, sous-ensemble latin, `font-display: swap`.
- Rayons : pilule 9999 px ; cartes 28 px ; feuilles 32 px en haut.
- Cibles : 44 px minimum (48 px sur Android si possible) ; champs et bouton principal 56 px.
- Espacements : 4, 8, 16, 24, 32 ; marge d'écran 20 px.
- Ombres : niveaux 1 à 4 tels que dans `DESIGN.md`.
- Durées : 120 ms (pression), 220 ms (apparition), 320 ms (feuille), 700 ms (caméra). Courbe `cubic-bezier(.2,.8,.2,1)`.
- Thème sombre : dériver de `carte_mode_sombre_dark_theme`, appliqué avant le premier rendu, contraste >= 4,5:1.

## 3.3 Composants (`shared/ui`)
`LpButton` (primaire, secondaire, contour, danger ; états chargement et désactivé), `LpIconButton`, `LpStatusBadge` (GARDE, OUVERTE, FERMÉE, À CONFIRMER), `LpChip`, `LpSegmented`, `LpToggle`, `LpSlider`, `LpSearchField`, `LpPharmacyRow`, `LpPharmacyCard`, `LpBottomSheet`, `LpTabBar`, `LpTopBar`, `LpMap`, `LpEmptyState`, `LpSkeleton`, `LpBanner`, `LpToast`, `LpDialog`, `LpSwipeRow`.

**Définition de fini de tout composant :** entrées typées ; clair et sombre ; FR et EN ; rôle et libellé accessibles ; cible >= 44 px ; texte à 130 % sans coupure ; test unitaire ; présent dans `/dev/catalog` (absent des builds de release).

## 3.4 Corrections obligatoires de la maquette
| Défaut | Correction |
|---|---|
| CDN Tailwind, Google Fonts, images `lh3.googleusercontent.com` | Tout local ; images distantes supprimées |
| Logo cassé | Créer un logo SVG (goutte de localisation et croix), variantes clair et sombre |
| Noms de pharmacies tronqués | 2 lignes ; boutons dessous si la largeur manque ; jamais d'ellipse sur un nom |
| Barre du bas qui déborde ou change selon l'écran | 4 onglets : Carte, Gardes, Favoris, Réglages ; 320 à 600 dp |
| Boutons de démonstration | Supprimés ; chaque état devient réel |
| Chiffres, partenariats, services inventés | Supprimés ou calculés |
| Icône « personne » sans compte | Bouton « Urgences » |
| « 15 » présenté comme numéro d'urgence | Numéros issus de `emergency.json` vérifié |
| `alert()`, API web directes | Plugins Capacitor et composants |

Écris `scripts/ci/check-forbidden.mjs` : échec si le code ou les assets contiennent `cdn.tailwindcss`, `fonts.googleapis`, `lh3.googleusercontent`, `ONPC`, `MINSANTE`, `OFFICINE CERTIFIÉE`, `Trafic fluide`, `OFFICINES 237`, `Chargement (Skeleton)`, `Tester Confirmation`, `alert(`, `console.log`.

---

# PARTIE 4 : DONNÉES

## 4.1 Sources autorisées
| Source | Usage | Licence |
|---|---|---|
| OpenStreetMap (Overpass, User-Agent explicite, une requête par ville, au plus une fois par jour) | Base : position, nom, téléphone, horaires | ODbL |
| Overture Maps « places » (CLI `overturemaps`) | Complément : téléphones, adresses ; filtrer sur la confiance, attendre des doublons | CDLA Permissive 2.0 / Apache 2.0 |
| `data/overrides/*.yml` | Corrections vérifiées | Projet |
| `data/duty/inbox/` | Gardes fournies ou saisies avec autorisation | Selon accord |
| Google Places | **Interdit** (stockage non permis) | |
| Sites tiers d'annuaires ou de gardes | **Interdit sans accord écrit** | |
| Tableau de l'Ordre (liste nominative de pharmaciens) | **Ne pas importer** (données personnelles) | |

La base fusionnée est publiée sous ODbL avec attribution.

## 4.2 Schémas (JSON Schema dans `data/schema/`)
```ts
export type Pharmacy = {
  lpId: string;                    // ULID, attribué une fois, jamais réutilisé
  refs: { osm?: string; overture?: string };
  name: string; aliases: string[];
  lat: number; lon: number;
  phones: string[];                // E.164
  city: 'douala' | 'yaounde';
  quartier?: string; landmark?: string;
  openingHours?: string;
  bank?: 'left' | 'right';         // rive du Wouri à Douala
  verifiedAt?: string; closedPermanently?: boolean;
  sources: { name: string; retrievedAt: string }[];
};
export type Coverage = {
  id: string; city: Pharmacy['city']; start: string; end: string;  // ISO +01:00, [start, end[
  source: { name: string; url?: string; authorization: string; retrievedAt: string };
};
export type Duty = { coverageId: string; lpId: string };
export type Manifest = {
  schema: 1; version: string; generatedAt: string;
  files: { path: string; sha256: string; bytes: number }[];
  app: { minSupported: string; latest: string; disabled: string[];
         notice?: { fr: string; en: string } };
};
```

## 4.3 Pipeline (`scripts/data/`)
1. `fetch-osm`, `fetch-overture` : écrivent dans `data/raw/`.
2. `normalize` : casse, abréviations (« Ph. » → « Pharmacie »), téléphones.
3. `match` : rapproche avec `data/registry.json` (lp_id ↔ références). Candidat si distance < 80 m et similarité de nom >= 0,85. Entre 0,6 et 0,85 : file de revue, jamais de fusion automatique.
4. `apply-overrides`.
5. `validate` (bloquant) : schéma ; `^\+237[26]\d{8}$` ; numéro partagé par deux fiches → retiré des deux et signalé ; point dans l'emprise de la ville ; `end > start` ; garde sans `lpId` connu → refus.
6. `publish` : un fichier par ville, `manifest.json`, `sha256`.
7. Protection : si le nombre de pharmacies d'une ville chute de plus de 20 %, ne rien publier et ouvrir une issue.

Une fiche disparue d'OSM n'est pas supprimée : elle est marquée et revue.

## 4.4 Gardes
- `tools/duty-entry/` : page HTML locale, sans serveur. On colle le texte d'un planning, elle propose les correspondances avec les fiches, l'humain confirme chaque ligne, elle produit le fichier à déposer dans `data/duty/inbox/`.
- Alternative : formulaire d'issue GitHub + workflow qui crée une PR.
- `authorization` obligatoire (référence de l'accord). Fichier sans elle : refusé.
- Workflow toutes les heures : publie, et ouvre une issue si une ville n'a pas de couverture pour les 24 h à venir.
- **Tant qu'aucune autorisation n'existe :** aucune garde en production, drapeau `duty` vide, texte « Les gardes ne sont pas encore disponibles. Appelez la pharmacie. » Les gardes fictives n'existent que dans les tests (`e2e/fixtures`), jamais dans un build de release (contrôle CI).
- Rédige `docs/DEMANDE_AUTORISATION.md` : lettres prêtes à envoyer à l'Ordre, à la délégation régionale de la santé et à un éditeur de listes.

## 4.5 Mesure de couverture (tâche T-010)
Workflow manuel `measure.yml` exécutant le script de l'annexe F, résultat écrit dans `docs/COUVERTURE.md`.

## 4.6 Base locale SQLite
```sql
CREATE TABLE pharmacy (lp_id TEXT PRIMARY KEY, name TEXT NOT NULL, name_norm TEXT NOT NULL,
  lat REAL NOT NULL, lon REAL NOT NULL, city TEXT NOT NULL, quartier TEXT, landmark TEXT,
  phones TEXT NOT NULL, opening_hours TEXT, bank TEXT, verified_at TEXT, closed INTEGER DEFAULT 0, payload TEXT NOT NULL);
CREATE INDEX ix_pharmacy_city ON pharmacy(city);
CREATE INDEX ix_pharmacy_name ON pharmacy(name_norm);
CREATE TABLE coverage (id TEXT PRIMARY KEY, city TEXT NOT NULL, start_ms INTEGER NOT NULL,
  end_ms INTEGER NOT NULL, source TEXT NOT NULL);
CREATE INDEX ix_coverage ON coverage(city, start_ms, end_ms);
CREATE TABLE duty (coverage_id TEXT NOT NULL REFERENCES coverage(id) ON DELETE CASCADE,
  lp_id TEXT NOT NULL, PRIMARY KEY (coverage_id, lp_id));
CREATE TABLE favorite (lp_id TEXT PRIMARY KEY, snapshot TEXT NOT NULL, added_ms INTEGER NOT NULL);
CREATE TABLE recent_search (query TEXT PRIMARY KEY, at_ms INTEGER NOT NULL);
CREATE TABLE kv (k TEXT PRIMARY KEY, v TEXT NOT NULL);
```
Migrations numérotées et testées de la version 1 à la dernière. Les favoris survivent à toute synchronisation.

## 4.7 Synchronisation
```ts
async function sync(): Promise<SyncResult> {
  const res = await http.get(manifestUrl, { etag: await kv.get('etag') });
  if (res.status === 304) return { changed: false };
  const manifest = parseManifest(res.body);                 // validation stricte
  const files = await Promise.all(
    changedFiles(manifest).map(async f => {
      const bytes = await http.getBytes(base + f.path);
      if (await sha256(bytes) !== f.sha256) throw new AppError('INTEGRITY');
      return parse(f.path, bytes);
    }));
  await db.transaction(tx => replaceData(tx, files));        // tout ou rien
  await kv.set('etag', res.etag);                            // seulement après succès
  return { changed: true };
}
```
Déclenchement : au démarrage et au retour au premier plan si la dernière vérification date de plus de 60 min, et au tirer-pour-rafraîchir. Délai 10 s, 2 relances avec attente croissante et aléa. Un échec garde l'ancienne donnée. Un jeu de données est embarqué dans l'application (moins de 1,5 Mo compressé).

---

# PARTIE 5 : LOGIQUE MÉTIER

## 5.1 Statut
```ts
export type Status =
  | { kind: 'garde'; until: number; source: string; retrievedAt: string }
  | { kind: 'ouverte'; until?: number; basis: 'horaires' }
  | { kind: 'fermee'; opensAt?: number; basis: 'horaires' }
  | { kind: 'a_confirmer'; reason: 'no_hours' | 'holiday' | 'invalid_hours' };

export function resolveStatus(p: Pharmacy, now: number, coverages: Coverage[],
    duties: Duty[], hours: HoursEvaluator, isHoliday: (t: number) => boolean): Status | null {
  if (p.closedPermanently) return null;
  const active = coverages
    .filter(c => c.city === p.city && Date.parse(c.start) <= now && now < Date.parse(c.end))
    .filter(c => duties.some(d => d.coverageId === c.id && d.lpId === p.lpId))
    .sort((a, b) => Date.parse(b.end) - Date.parse(a.end));
  const c = active[0];
  if (c) return { kind: 'garde', until: Date.parse(c.end),
                  source: c.source.name, retrievedAt: c.source.retrievedAt };
  if (!p.openingHours) return { kind: 'a_confirmer', reason: 'no_hours' };
  if (isHoliday(now) && !/\bPH\b|24\/7/.test(p.openingHours))
    return { kind: 'a_confirmer', reason: 'holiday' };
  return hours.evaluate(p.openingHours, now)
      ?? { kind: 'a_confirmer', reason: 'invalid_hours' };
}
```
- Séparément, `dutyKnown(city, now)` = au moins une couverture active. Faux signifie « gardes inconnues », jamais « aucune garde ».
- Recalcul à la prochaine échéance connue (au plus 60 s) et au retour au premier plan.
- Jours fériés : `holidays.json` par année, fêtes mobiles comprises, vérifié ; année absente → alerte CI.

## 5.2 Proximité
- Haversine et index `geokdbush`. Affichage « à vol d'oiseau » ; aucune durée sans itinéraire.
- Rayon par défaut 5 km, réglable de 1 à 20.
- Liste principale : 5 plus proches correspondant aux filtres, puis « Voir les autres ».
- Filtre « De garde » sans résultat dans le rayon : afficher les gardes les plus proches hors rayon, clairement indiquées.
- Douala : si la rive diffère, mention « autre rive ».
- Tri : distance (défaut) ou nom.

## 5.3 Recherche
Locale. Normalisation NFD sans accents ni ponctuation. Ordre : préfixe du nom, mot du nom, alias, quartier, repère. Une faute tolérée pour les mots de 4 lettres et plus. Anti-rebond 120 ms. 30 résultats puis pagination. Si p95 > 16 ms sur 2 000 fiches, passer dans un Web Worker.

## 5.4 Appel, itinéraire externe, partage
- Appel : `tel:` (composeur, sans permission d'appel). Plusieurs numéros : feuille de choix. Appui long : copier.
- « Y aller » Android : intent `geo:LAT,LON?q=LAT,LON(Nom)` avec repli `https://www.google.com/maps/dir/?api=1&destination=LAT,LON`. iOS : Apple Plans ou Google Maps au choix.
- Partage : nom, adresse, téléphone, lien carte, mention « vérifiez par appel ».

---

# PARTIE 6 : NAVIGATION DANS L'APPLICATION

## 6.1 Routes
| Route | Écran | Garde d'accès | Version |
|---|---|---|---|
| `/splash` | Démarrage | | R1 |
| `/onboarding` | 3 étapes | si jamais vu | R1 |
| `/permission` | Localisation | | R1 |
| `/tabs/map` | Carte | onboarding terminé | R1 |
| `/tabs/duty` | Gardes | idem | R1 |
| `/tabs/favorites` | Favoris | idem | R1 |
| `/tabs/settings` | Réglages | idem | R1 |
| `/search` | Recherche | | R1 |
| `/pharmacy/:lpId` | Fiche | fiche existante, sinon état « introuvable » | R1 |
| `/legal/:doc` | Confidentialité, conditions, avertissement, licences | accessible sans onboarding | R1 |
| `/help/status`, `/diagnostics`, `/about` | | | R1 |
| `/report/:lpId` | Signalement | | R1 (message), R2 (formulaire) |
| `/route/:lpId` | Aperçu d'itinéraire | drapeau `route` | R2 |
| `/navigate/:lpId`, `/arrived/:lpId` | Navigation, arrivée | drapeau `navigation` | R3 |

Toutes les fonctionnalités sont chargées à la demande (`loadComponent`), la carte étant préchargée après le premier rendu.

## 6.2 Comportements
- `ion-tabs` : chaque onglet garde sa pile ; la carte garde centre, zoom, sélection et filtres.
- Feuilles (filtres, ville, urgences, choix du numéro) : couches, pas des routes ; fermées par ✕, voile, glissement, bouton retour.
- Retour Android et geste prédictif : ferme la couche la plus haute, puis replie le panneau, puis remonte la pile ; à la racine de la carte, quitte l'application. En navigation : confirmer l'arrêt.
- Liens profonds : `locapharm://pharmacy/{lpId}` ; liens web vérifiés quand un domaine existera.
- Restauration après mort du processus : onglet, fiche ouverte, filtres.
- Transitions : poussée horizontale 220 ms ; liste vers fiche en transition partagée si fluide, sinon poussée ; `prefers-reduced-motion` : fondu.

---

# PARTIE 7 : ÉCRANS

Pour chaque écran : états **chargement, contenu, vide, erreur, hors ligne**, FR/EN, clair/sombre, TalkBack et VoiceOver, tailles 320×640, 360×800, 412×915, tablette.

## 7.1 Splash (`splash_screen_locapharm`)
Splash natif de même couleur que l'écran web. Initialise base, migrations, thème, langue. Sortie dès que prêt, au plus 1,5 s. Retirer « Réseau national actif ».
**DoD :** aucun flash blanc ; base corrompue → reconstruction depuis le jeu embarqué.

## 7.2 Onboarding (`onboarding_3_tapes`)
3 pages balayables, points animés, « Passer », « Suivant », « Commencer ». Page 3 : « Y aller » avec votre application de cartes (aucune promesse de guidage en R1). Dernière page : acceptation des conditions et lien vers la confidentialité, avec l'avertissement « information indicative, appelez avant de vous déplacer ».
**DoD :** vu une seule fois ; retour Android page par page.

## 7.3 Localisation (`permission_localisation`)
Explication **avant** la demande système. États : accordée précise, approximative, refusée, refusée définitivement (bouton réglages), GPS coupé. Toujours l'option « Choisir ma ville ».
**DoD :** application entièrement utilisable sans permission ; retour des réglages détecté.

## 7.4 Carte (`carte_des_pharmacies`, `carte_liste_d_pli_e_85_skeleton`, `carte_mode_sombre_dark_theme`)
- Haut : logo, bouton Urgences. Ligne : recentrer, recherche, filtres (pastille = nombre actif). Puces : Toutes, De garde, Ouvertes, 24h/24.
- Carte : regroupements, marqueurs par statut, point utilisateur, cercle de précision, attribution toujours visible.
- Panneau à 3 crans (aperçu, moitié, 85 %) : compteur réel, tri, bandeau « Appelez avant de vous déplacer », lignes (nom, statut, distance, quartier, appel, Y aller), source et date des données.
- Toucher un marqueur ou une ligne : sélection, caméra, ligne visible. Deuxième toucher : fiche.
- États : localisation en cours (afficher tout de suite la dernière position ou la ville), précision faible, hors Cameroun (choisir une ville), tuiles indisponibles (liste seule, message).
**DoD :** liste affichée < 500 ms après une position ; budgets § 9 tenus ; utilisable entièrement depuis la liste avec un lecteur d'écran.

## 7.5 Filtres (`filtres_bottom_sheet`)
Rayon 1 à 20 km, statuts (combinaison OU), tri, « avec téléphone » (désactivé par défaut), bouton « Afficher N pharmacies » avec N exact, réinitialiser.
**DoD :** synchronisé avec les puces ; persistant ; test de N sur jeux connus.

## 7.6 Recherche (`recherche_suggestions`)
Champ focalisé, villes, recherches récentes (10, effaçables), résultats, état vide avec quartiers voisins réels et « signaler une pharmacie manquante ».
**DoD :** fonctionne sans réseau ; clavier ne masque rien.

## 7.7 Fiche (`d_tail_pharmacie_du_centre`)
Nom, statut avec base (« garde jusqu'à… », « selon horaires déclarés »), adresse et repère, distance, mini-carte non interactive détruite à la sortie, horaires, période de garde si connue, source et date, numéros, favori, partage, « Y aller », « Signaler une erreur ». Services : seulement ceux présents dans les données.
**DoD :** numéro absent géré ; fiche retirée des données lisible depuis un favori.

## 7.8 Gardes (`pharmacies_de_garde_s_lecteur`)
Ville, « Maintenant » / « Cette semaine » (groupé par jour), cartes, bandeau source et période. États distincts : liste active, **gardes inconnues**, liste expirée (dernière mise à jour indiquée, aucune carte marquée « de garde »).
**DoD :** bascule automatique à la fin d'une période, testée avec une horloge simulée.

## 7.9 Favoris (`favoris_gestion_des_officines`)
Liste, statut recalculé, glisser pour retirer avec « Annuler » 5 s, alternative au geste (menu), état vide.
**DoD :** persiste après redémarrage et mise à jour de l'app.

## 7.10 Réglages (`param_tres_r_glages`)
Langue, thème, unités, rayon par défaut, ville par défaut, haptique, données (date, version, synchroniser, vider le cache), aide statuts, confidentialité, conditions, avertissement, licences, contact, signaler un bug, version.
**DoD :** chaque réglage agit immédiatement et persiste ; aucun réglage décoratif (rappels de garde : seulement si la notification locale est réellement implémentée).

## 7.11 États système (`tats_syst_me_r_seau`)
Hors ligne, erreur serveur avec « Réessayer », aucun résultat avec « Élargir », premier lancement sans réseau (liste embarquée utilisable).
**DoD :** jamais de chargement infini.

## 7.12 Urgences (nouvelle feuille)
Numéros vérifiés (source et date dans `emergency.json`), appel en un toucher, partage de ma position. **Si un numéro n'est pas vérifiable, ne pas l'afficher.**

## 7.13 Signalement (`signaler_une_erreur`)
R1 : motif puis e-mail ou message pré-rempli à `CONTACT_EMAIL`. R2 : formulaire complet (motif, épingle déplaçable, précisions 500 caractères, contact facultatif avec consentement), file locale, statut honnête « en attente » ou « envoyé ».

## 7.14 R2 : Aperçu d'itinéraire (`aper_u_d_itin_raire_3d`)
Carte inclinée, tracé qui se dessine, modes à pied et voiture (moto : durée estimée marquée `~`), distance, durée, heure d'arrivée, alternatives. Aucun « trafic ». Le premier calcul affiche : « Votre position de départ est envoyée au service d'itinéraire. » Repli : « Ouvrir dans une autre application ».

## 7.15 R3 : Navigation et arrivée (`guidage_gps_en_direct`, `cran_d_arriv_e_confirmation`)
Voir § 10.

---

# PARTIE 8 : UX

- Action principale dans la zone du pouce. 3 touchers au plus jusqu'à l'appel.
- Retour visuel en moins de 100 ms (état pressé, haptique léger pour sélection et crans).
- Squelettes seulement au-delà de 150 ms de chargement ; aucune page blanche.
- Affichage immédiat du cache puis actualisation silencieuse, sans saut de liste sous le doigt.
- Messages : ce qui se passe, ce que je peux faire. Jamais de code d'erreur brut.
- La couleur n'est jamais le seul indicateur : texte et icône.
- Mode nuit et plein soleil vérifiés.
- Actions destructrices annulables.
- Permissions demandées au moment utile, avec explication.

---

# PARTIE 9 : FLUIDITÉ ET OPTIMISATION

## 9.1 Budgets (appareil de référence : Android 2 à 3 Go de RAM)
| Mesure | Budget |
|---|---|
| Démarrage à froid → liste utilisable | < 2,5 s |
| Image pendant geste ou animation (p95) | < 16,7 ms |
| Réponse au toucher | < 100 ms |
| JS initial compressé, hors carte | < 350 Ko |
| APK universel | < 30 Mo |
| Mémoire après 10 min | < 300 Mo, sans croissance continue |
| Données réseau d'une synchro sans changement | < 3 Ko |

Un budget dépassé fait échouer la CI quand il est mesurable en CI.

## 9.2 Règles
1. Sans Zone.js, signals, `OnPush`, `computed` pour les dérivés, `track` stable dans les boucles.
2. N'animer que `transform` et `opacity`.
3. Pas de `backdrop-filter` ni d'ombre animée au-dessus de la carte.
4. Liste > 50 éléments : défilement virtuel.
5. Carte : couches GeoJSON avec regroupement, `setFeatureState` pour la sélection, `setData` seulement si les données changent, un seul marqueur HTML (utilisateur), une seule carte vivante, `map.remove()` à la destruction, ratio de pixels plafonné à 2.
6. Écouteurs passifs ; travail lourd hors du fil principal.
7. Mode économie (automatique si images lentes, ou réglage) : ni 3D, ni pulsations.

## 9.3 Panneau du bas
```ts
onPointerDown(e: PointerEvent) {
  this.anim?.commitStyles(); this.anim?.cancel();        // interrompre sans saut
  this.startY = e.clientY - this.y; this.samples = [];
  this.el.setPointerCapture(e.pointerId);
}
onPointerMove(e: PointerEvent) {
  if (!this.el.hasPointerCapture(e.pointerId)) return;
  this.y = rubberBand(e.clientY - this.startY, this.minY, this.maxY);
  this.samples = [...this.samples.slice(-4), { y: this.y, t: e.timeStamp }];
  cancelAnimationFrame(this.raf);
  this.raf = requestAnimationFrame(() =>
    this.el.style.transform = `translate3d(0, ${this.y}px, 0)`);
}
onPointerUp() {
  cancelAnimationFrame(this.raf);
  const target = nearest(this.snaps, this.y + velocity(this.samples) * 180);
  this.anim = this.el.animate(
    [{ transform: `translate3d(0, ${this.y}px, 0)` },
     { transform: `translate3d(0, ${target}px, 0)` }],
    { duration: 320, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'forwards' });
  this.y = target;
}
```
Gérer aussi `pointercancel`, l'arbitrage avec le défilement interne et l'alternative accessible (boutons agrandir et réduire).

## 9.4 Carte et marqueur
```ts
map.easeTo({ center, zoom: 16, padding: { bottom: sheetHeight }, duration: 700 });

const lerpAngle = (a: number, b: number, t: number) =>
  a + (((((b - a) % 360) + 540) % 360) - 180) * t;

function glide(marker: Marker, to: LngLat, ms = 900): () => void {
  const from = marker.getLngLat(), t0 = performance.now();
  let raf = 0;
  const step = (now: number) => {
    const t = Math.min(1, (now - t0) / ms);
    marker.setLngLat([from.lng + (to.lng - from.lng) * t, from.lat + (to.lat - from.lat) * t]);
    if (t < 1) raf = requestAnimationFrame(step);
  };
  raf = requestAnimationFrame(step);
  return () => cancelAnimationFrame(raf);
}
```
Un geste de l'utilisateur arrête le suivi automatique.

## 9.5 Porte de performance (fin du sprint 1)
Prototype avec 2 000 points et le panneau. Mesure automatisée (Playwright, processeur ralenti ×4) et procédure manuelle sur téléphone (`chrome://inspect`). Si la carte web échoue sur appareil réel : évaluer `@capawesome/capacitor-maplibre` (natif, version 0.x, rendu derrière la WebView) derrière la même interface.

## 9.6 Images
| Type | Format | Règle |
|---|---|---|
| Logo, icônes, illustrations | SVG (sprite pour les icônes) | Aucune police d'icônes complète |
| Icône et splash | générés par `@capacitor/assets` | Icône adaptative Android ; icône iOS 1024 sans transparence |
| Marqueurs | SVG → `ImageBitmap` → `map.addImage(id, img, { pixelRatio: 2 })` | Recréés au changement de thème |
| Photos (R2) | WebP, 800 px, < 80 Ko, vignette 160 px | Droit écrit (porteur du projet, pharmacie) ou CC BY-SA avec auteur ; jamais Google |

Dimensions toujours fixées, `loading="lazy"`, `decoding="async"`, illustration de repli, cache 30 Mo avec éviction.

---

# PARTIE 10 : ITINÉRAIRE (R2) ET NAVIGATION (R3)

## 10.1 Routage
- L'app n'appelle que `ROUTING_URL` (Worker). La clé OpenRouteService reste un secret du Worker.
- Worker : validation des coordonnées (Cameroun seulement), arrondi à 4 décimales, cache 24 h, limite par IP (10/min, 100/jour), compteur quotidien, réponse 429 claire avant le quota (offre gratuite : 2 000 calculs/jour, 40/min), CORS, aucun journal de coordonnées.
- L'app : calcul **sur demande uniquement**, annulation de la requête précédente, cache local 30 min, délai 10 s.
- Indisponible : ligne droite annoncée comme telle et application externe.
- Ne pas utiliser le serveur public OSRM de FOSSGIS comme service de production (1 requête/s).

## 10.2 Moteur de navigation (fonctions pures, déterministe)
- États : `idle → preparing → navigating ⇄ rerouting → arrived | cancelled`, avec indicateur `gpsWeak`.
- Accrochage : projection sur la polyligne dans une fenêtre autour du segment courant ; pas de recul > 30 m.
- Hors tracé : écart > max(40 m, 2 × précision) sur 3 positions et 5 s ; 10 s minimum entre recalculs ; 3 échecs → guidage au cap.
- Positions : rejeter précision > 100 m et vitesse implicite > 70 m/s ; lisser.
- Cap : cap GPS au-delà de 1,5 m/s, sinon boussole (filtre circulaire). Tester la boussole sur appareil ; plugin natif si nécessaire, iOS compris.
- Consignes : à pied 50 m et 15 m ; véhicule 400, 150 et 30 m ; une seule fois ; une nouvelle annule l'ancienne.
- Arrivée : <= 30 m (50 m si précision faible) sur 2 positions.
- GPS faible : précision > 50 m ou rien depuis 8 s ; extrapolation 10 s au plus.
- Caméra : utilisateur à 65 % de la hauteur, zoom selon la vitesse, reprise du suivi 5 s après le dernier geste.
- Écran maintenu allumé ; **pas de localisation en arrière-plan** (consigné, annoncé à l'utilisateur).
- Voix FR et EN, coupable.
- Guidage au cap (sans réseau) : flèche et distance, « les rues ne sont pas prises en compte ».

## 10.3 Simulateur
`NavigationSimulator` rejoue des traces : bruit, saut, tunnel, demi-tour, sortie de route, immobilité, arrivée. Au moins 30 scénarios. Écran de simulation absent des releases.

## 10.4 Drapeau
`navigation` reste désactivé en production tant que la recette terrain (à pied et moto) n'est pas consignée par un humain.

---

# PARTIE 11 : MONTÉE EN CHARGE ET EXPLOITATION

## 11.1 Principe
Le téléphone fait le travail ; les données sont des fichiers statiques. La charge croît sur le CDN, pas sur un serveur applicatif.

## 11.2 Estimation à vérifier
10 000 utilisateurs quotidiens × 200 Ko × 30 jours ≈ 60 Go/mois si les données changent chaque jour. GitHub Pages a une limite souple de 100 Go/mois et ne doit pas servir une activité commerciale.
- `DATA_BASE_URL` configurable ; prévoir et documenter le passage à Cloudflare Pages ou R2.
- Fichiers par ville, noms avec empreinte (cache long), manifeste en cache court.
- Aléa de 0 à 15 min sur les synchronisations de fond.

## 11.3 Dépendances
| Service | Si indisponible |
|---|---|
| Données | Cache local et jeu embarqué |
| Tuiles (OpenFreeMap : sans garantie) | Liste complète ; `MapStyleProvider` permet de changer ; documenter un hébergement PMTiles |
| Routage | Application externe |
| Signalements | File locale |

## 11.4 Commande à distance
Via `manifest.app` : version minimale (bannière bloquante seulement pour un défaut grave ; l'appel reste toujours possible), fonctions désactivées, message d'information. Jamais de code téléchargé et exécuté.

## 11.5 Surveillance
Workflow horaire : manifeste accessible, fraîcheur des gardes, tuiles, Worker ; échec → issue GitHub. Aucune télémétrie dans l'app ; les plantages sont suivis dans Play Console et App Store Connect. Écran Diagnostic avec journal local de 500 lignes, sans position, copiable.

## 11.6 Documents d'exploitation
`docs/RUNBOOK.md` : garde fausse (corriger et publier en moins d'1 h), numéro erroné, demande de retrait d'une pharmacie, fuite d'un secret, release défectueuse (arrêt du déploiement progressif, correctif), perte d'accès à un service.

---

# PARTIE 12 : SÉCURITÉ

- HTTPS seulement ; `usesCleartextTraffic="false"` ; ATS activé sur iOS.
- CSP stricte avec liste des domaines (données, tuiles, Worker).
- Toute donnée distante est validée par schéma et affichée comme texte ; pas de `innerHTML`.
- Intégrité `sha256` des fichiers ; le manifeste vient uniquement de l'URL configurée.
- Débogage WebView désactivé en release ; `allowBackup="false"` ; composants non exportés sauf nécessité.
- Permissions : Internet, état réseau, localisation approximative et précise, vibration, maintien d'écran (R3). Interdites : appel direct, localisation en arrière-plan, contacts, stockage large.
- `CapacitorHttp` non activé globalement.
- Secrets uniquement dans GitHub et Cloudflare ; une clé présente dans l'APK est considérée publique.
- CI : `npm audit` (échec si élevé en dépendance de production), gitleaks, CodeQL, Dependabot, actions épinglées par SHA, droits minimaux, jamais de secrets pour les PR de forks, SBOM.
- `docs/THREAT_MODEL.md` : données de garde falsifiées, compte GitHub compromis (double authentification), signalements abusifs, épuisement de quota.

---

# PARTIE 13 : TESTS

## 13.1 Niveaux
| Niveau | Outil | Contenu |
|---|---|---|
| Unitaires | Vitest | statut, géo, recherche, pipeline, formats, moteur de navigation |
| Composants | Testing Library | états, accessibilité, événements |
| Intégration | Vitest + base SQLite en mémoire, HTTP simulé | synchro, migrations, dépôts, filtres → liste |
| Contrats | fixtures réelles enregistrées | formats OSM, Overture, routage, manifeste |
| Bout en bout web | Playwright | parcours, géolocalisation émulée, tuiles simulées |
| Appareil | Maestro sur émulateur Android et simulateur iOS | lancement, parcours critiques, permissions, retour, redémarrage |
| Visuel | captures Playwright | chaque écran et état, clair et sombre, comparées à la référence validée |
| Accessibilité | axe + liste manuelle TalkBack/VoiceOver | |
| Performance | Playwright avec processeur ralenti | budgets § 9 |
| Worker | Vitest (environnement Workers) | validation, limites, cache |

## 13.2 Scénarios d'intégration obligatoires
1. Premier lancement sans réseau → liste embarquée → appel.
2. Permission refusée → Douala, Akwa → liste triée → fiche.
3. Permission approximative → mention affichée.
4. Synchro réussie → nouvelle garde visible.
5. `sha256` faux → ancienne donnée intacte.
6. Coupure pendant la synchro → base cohérente.
7. Horloge à 1 s avant puis après la fin d'une garde.
8. Aucune couverture → « gardes inconnues ».
9. Téléphone réglé sur un autre fuseau → même statut.
10. Favori conservé après synchro qui retire la fiche.
11. Migration depuis chaque ancienne version.
12. Changement de langue et de thème à chaud, puis redémarrage.
13. Disque plein, JSON invalide, erreur 500, délai dépassé.
14. 50 ouvertures et fermetures de fiche sans fuite mémoire.
15. Filtre « De garde » vide dans le rayon → gardes hors rayon signalées.

## 13.3 Couverture
`core/` : 90 % des lignes et 85 % des branches. Global : 75 %. Un test instable est corrigé, jamais ignoré.

## 13.4 Commande unique
`npm run verify` = format, lint, types, parité i18n, interdits, tests unitaires et d'intégration, validation des données, build, budgets.

---

# PARTIE 14 : CI/CD (GitHub Actions)

## 14.1 Workflows
| Fichier | Déclencheur | Contenu |
|---|---|---|
| `ci.yml` | PR et push | `verify`, Playwright, APK de test en artefact |
| `android.yml` | appelé par ci et release | Gradle, lint Android, émulateur + Maestro |
| `ios.yml` | PR sur `main`, release | runner macOS, build simulateur sans signature, Maestro |
| `release.yml` | tag `v*` ou manuel | portes, APK et AAB signés, IPA si certificats, release GitHub |
| `data.yml` | planifié et `data/**` | pipeline, validation, publication Pages |
| `measure.yml` | manuel | couverture |
| `monitor.yml` | horaire | surveillance |
| `worker.yml` | `tools/worker/**` | tests, déploiement |
| `codeql.yml` | hebdomadaire | analyse |

## 14.2 Squelette de `ci.yml`
```yaml
name: ci
on: { pull_request: {}, push: { branches: [main] } }
permissions: { contents: read }
concurrency: { group: ci-${{ github.ref }}, cancel-in-progress: true }
jobs:
  verify:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@<SHA>
      - uses: actions/setup-node@<SHA>
        with: { node-version-file: .nvmrc, cache: npm }
      - run: npm ci
      - run: npm run verify
      - run: npx playwright install --with-deps chromium && npm run e2e
  apk:
    needs: verify
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@<SHA>
      - uses: actions/setup-node@<SHA>
        with: { node-version-file: .nvmrc, cache: npm }
      - uses: actions/setup-java@<SHA>
        with: { distribution: temurin, java-version: '<version exigée par Capacitor>' }
      - run: npm ci && npm run build && npx cap sync android
      - run: ./gradlew assembleDebug
        working-directory: android
      - uses: actions/upload-artifact@<SHA>
        with: { name: apk-debug, path: android/app/build/outputs/apk/debug/*.apk }
```
Remplace chaque `<SHA>` par l'empreinte réelle de la version stable de l'action.

## 14.3 Versions et release
- SemVer issu des commits conventionnels. `versionCode = MAJEUR*1000000 + MINEUR*1000 + PATCH`, strictement croissant ; même logique pour le numéro de build iOS.
- R1 = `v1.0.0`, R2 = `v1.1.0`, R3 = `v2.0.0`, déclenchées explicitement.
- Artefacts : `locapharm-vX.Y.Z.apk`, `.aab`, `.sha256`, SBOM, attestation de provenance, notes en français, symboles et mapping R8 conservés.
- Sans secrets de signature : publier seulement un artefact de test nommé `-debug`, jamais une release de production.

## 14.4 Signature Android
`scripts/ci/setup-signing.sh`, **lancé par l'humain sur sa machine** : génère la clé (RSA 4096) hors du dépôt, envoie `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD` avec `gh secret set`, rappelle de sauvegarder la clé en deux lieux. Refuse d'écraser. Documenter Play App Signing (clé de téléversement).

## 14.5 iOS
fastlane avec clé d'API App Store Connect (`ASC_KEY_ID`, `ASC_ISSUER_ID`, `ASC_KEY_P8`) et certificats (`match` avec dépôt privé ou secrets). Sans eux : build simulateur seulement. Utiliser la version de Xcode exigée par Apple à la date de l'exécution.

## 14.6 Protection
`main` : PR obligatoire, contrôles requis, historique linéaire. Configure-la avec `gh api` si les droits le permettent, sinon note-le.

---

# PARTIE 15 : PUBLICATION SUR LES STORES

## 15.1 Exigences relevées le 13/12/2026 (revérifier avant chaque envoi)
| Sujet | Exigence | Action |
|---|---|---|
| Google Play, API cible | Android 16 (API 36) depuis le 31/08/2026 ; la suivante est annoncée pour août 2027 | `targetSdkVersion 36` au moins |
| Compte Play personnel récent | Test fermé : 12 testeurs inscrits 14 jours d'affilée avant la production | Recruter 15 testeurs ; kit de test dans `store/` |
| Vérification des développeurs Android | Déploiement mondial à partir de janvier 2027, APK hors store compris | S'inscrire et enregistrer `cm.locapharm.app` avec sa clé |
| Déclaration « applications de santé » | Obligatoire sur Play | Préparer les réponses |
| Apple | Xcode 26 et SDK iOS 26 aujourd'hui ; à partir d'avril 2027, SDK iOS 27 et cible iOS 15 au moins | Cible iOS 15 minimum |
| Apple | Manifeste de confidentialité, étiquettes « App Privacy », URL de confidentialité | Fournis |
| Cameroun | Loi n° 2024/017 sur les données personnelles, échéance de conformité au 23/06/2026 | Analyse dans `docs/CONFORMITE.md`, à faire relire par un juriste |

## 15.2 Autres exigences à traiter
Bord à bord Android et zones sûres ; geste retour prédictif ; bibliothèques natives compatibles pages de 16 Ko ; grands écrans (l'orientation peut y être ignorée) ; Apple : l'app doit offrir une vraie fonction au-delà d'un site web (hors ligne, favoris, appel) ; texte de permission iOS explicite.

`NSLocationWhenInUseUsageDescription`
- FR : « Locapharm utilise votre position pour classer les pharmacies par proximité. »
- EN : “Locapharm uses your location to sort pharmacies by distance.”

## 15.3 Contenu de `store/`
`fr/` et `en/` : titre (30 caractères), sous-titre, description courte (80), longue (4 000), mots-clés iOS, notes de version ; icône 512, bannière 1024×500, captures téléphone et tablette aux tailles exigées (générées par script, **sans données fictives présentées comme réelles**) ; réponses « Sécurité des données », « App Privacy », classification d'âge, déclaration santé ; notes pour l'examinateur ; politique et conditions publiées sur GitHub Pages ; page d'assistance.

### Fiche (base)
- Titre : « Locapharm : pharmacies »
- Courte : « Trouvez une pharmacie proche à Douala et Yaoundé et appelez-la. »
- Longue : présenter proximité, appel, favoris, hors ligne, source des données, avertissement. **N'annoncer les gardes que si elles sont réellement publiées.**

### Déclarations de données
| Version | Situation réelle à déclarer |
|---|---|
| R1 | Position traitée sur l'appareil, non envoyée par l'app ; aucune donnée collectée par le porteur ; les services de tuiles et d'hébergement reçoivent l'adresse IP et la zone demandée |
| R2 | Position de départ envoyée au service d'itinéraire (traitement éphémère) ; signalements : contenu, position d'épingle, téléphone facultatif |

Vérifie les définitions de chaque formulaire et **mets à jour les déclarations et la politique avant d'activer une fonction.**

## 15.4 Liste d'envoi (`docs/RELEASE_CHECKLIST.md`)
Compte, identité vérifiée, contact, URL de politique, captures, déclarations, AAB signé, test interne, test fermé, rapport pré-lancement, déploiement progressif (10 %, 50 %, 100 %), surveillance 48 h.

---

# PARTIE 16 : BACKLOG ET DÉFINITIONS DE FINI

## 16.1 Définition de fini commune
Une tâche est « faite » si : code typé et lint propre ; tests ajoutés et verts ; FR/EN ; clair/sombre et accessibilité si elle touche l'UI ; états d'erreur traités ; documentation à jour ; `npm run verify` réussi ; preuve notée dans `PROGRESS.md`. Ce qui exige un appareil ou un compte est marqué « à valider par un humain », jamais « vérifié ».

## 16.2 Cycle d'un sprint
Branche `sprint/N-nom` → commits petits → PR → CI verte → auto-revue (sécurité, performance, accessibilité) → correction → fusion → rapport `docs/reports/SPRINT_N.md` → sprint suivant sans attendre.

## Sprint 0 : fondations et risques
| ID | Tâche | DoD spécifique |
|---|---|---|
| T-001 | Dépôt, `CLAUDE.md`, docs, licences | Premier commit poussé |
| T-002 | Extraire et inventorier la maquette | `docs/DESIGN_AUDIT.md` : chaque écran, composants, défauts |
| T-003 | Projet Angular + Ionic + Capacitor Android et iOS | `npm start` et `npm run build` réussissent |
| T-004 | Lint, format, types stricts, commitlint, `verify` | Une erreur volontaire fait échouer |
| T-005 | `ci.yml` et APK de test | Artefact téléchargeable, URL notée |
| T-006 | `ios.yml` | Build simulateur vert |
| T-007 | Tailwind, jetons, polices, sprite d'icônes | Aucune requête externe au rendu |
| T-008 | Versions et compatibilité des plugins | `docs/TECH_NOTES.md` |
| T-009 | Demandes d'autorisation et `A_FAIRE_HUMAIN.md` | Lettres prêtes |
| T-010 | Mesure de couverture | `COUVERTURE.md` avec chiffres ou cause de l'échec |

## Sprint 1 : design system et coquille
| ID | Tâche | DoD spécifique |
|---|---|---|
| T-101 | Thèmes clair, sombre, auto | Aucun flash |
| T-102 | i18n et parité | Clé manquante = échec CI |
| T-103 | Composants `Lp*` et catalogue | § 3.3 |
| T-104 | Onglets, routes, retour, transitions | § 6 testé de bout en bout |
| T-105 | Panneau du bas | Gestes, interruption, accessibilité |
| T-106 | Carte, styles clair et sombre, attribution | Libérée à la destruction |
| T-107 | Porte de performance | Mesures consignées, décision prise |
| T-108 | Logo, icônes, splash | Android et iOS |

## Sprint 2 : données et métier
| ID | Tâche | DoD spécifique |
|---|---|---|
| T-201 | Schémas et collecte OSM, Overture | Tests de contrat |
| T-202 | Normalisation, rapprochement, `lp_id` | Identifiants stables entre deux exécutions |
| T-203 | Validation et publication Pages | Données invalides refusées |
| T-204 | SQLite, migrations, jeu embarqué | Scénarios 1 et 11 |
| T-205 | Synchronisation | Scénarios 4, 5, 6 |
| T-206 | Statut, horaires, jours fériés | 50 cas au moins |
| T-207 | Proximité et recherche | p95 < 16 ms sur 2 000 fiches |
| T-208 | Outil de saisie des gardes | Fichier valide produit, confirmation ligne par ligne |

## Sprint 3 : écrans principaux
| ID | Tâche | DoD spécifique |
|---|---|---|
| T-301 | Localisation et position | § 7.3 |
| T-302 | Splash et onboarding | §§ 7.1, 7.2 |
| T-303 | Carte, marqueurs, panneau | § 7.4 |
| T-304 | Filtres | § 7.5 |
| T-305 | Recherche | § 7.6 |
| T-306 | Fiche, appel, Y aller, partage | § 7.7 |

## Sprint 4 : écrans complémentaires
| ID | Tâche | DoD spécifique |
|---|---|---|
| T-401 | Gardes | § 7.8, scénarios 7 à 9 |
| T-402 | Favoris | § 7.9, scénario 10 |
| T-403 | Réglages | § 7.10, scénario 12 |
| T-404 | Urgences | § 7.12, sources consignées |
| T-405 | États système | § 7.11, scénario 13 |
| T-406 | Signalement R1, aide, diagnostic, à propos | Message pré-rempli correct |
| T-407 | Pages légales dans l'app et sur Pages | Accessibles hors ligne dans l'app |

## Sprint 5 : durcissement
| ID | Tâche | DoD spécifique |
|---|---|---|
| T-501 | Accessibilité | Aucune violation axe sérieuse ; liste manuelle fournie |
| T-502 | Performance et taille | Budgets § 9, R8 activé |
| T-503 | Sécurité | § 12 et modèle de menaces |
| T-504 | Parcours bout en bout et appareil | 15 scénarios |
| T-505 | Surveillance et runbook | Panne simulée → issue ouverte |

## Sprint 6 : livraison R1
| ID | Tâche | DoD spécifique |
|---|---|---|
| T-601 | `release.yml`, signature | APK et AAB signés ou blocage humain documenté |
| T-602 | Dossier `store/` complet | Longueurs vérifiées par script |
| T-603 | Conformité | `CONFORMITE.md`, déclarations |
| T-604 | Guides utilisateur, installation, testeurs | FR et EN |
| T-605 | Release candidate puis `v1.0.0` | Toutes les portes vertes ; recette humaine listée |

## Sprint 7 et 8 : R2
| ID | Tâche | DoD spécifique |
|---|---|---|
| T-701 | Worker de routage | Limites et cache testés |
| T-702 | Aperçu d'itinéraire | § 7.14 |
| T-703 | Worker de signalements, D1 privée, suppression à 90 jours, limite de débit | Aucune donnée personnelle publique |
| T-801 | Pack carte hors ligne (PMTiles par ville, pause, reprise, suppression) | Carte visible en mode avion |
| T-802 | Photos autorisées | Droit consigné pour chaque photo |
| T-803 | Déclarations et politique R2, release `v1.1.0` | Mises à jour avant activation |

## Sprint 9 et 10 : R3
| ID | Tâche | DoD spécifique |
|---|---|---|
| T-901 | Moteur et simulateur | 30 scénarios verts |
| T-902 | Position, cap, filtrage | Traces de test |
| T-903 | Écran de navigation, caméra, voix | 60 images/s sur trace rejouée |
| T-904 | Arrivée et guidage au cap | Sans réseau |
| T-1001 | Recette terrain (humaine) et batterie | Protocole fourni ; drapeau désactivé sans résultat |
| T-1002 | Release `v2.0.0` | Seulement si T-1001 consignée |

## 16.3 Rapport final
`docs/LIVRAISON.md` : fait, non fait, preuves (URL de CI et de release), taille des artefacts, couverture, budgets mesurés, décisions, et **liste ordonnée des actions humaines restantes**.

---

# ANNEXE A : politique de confidentialité (R1), à publier en FR et EN

**Politique de confidentialité de Locapharm**
Dernière mise à jour : {date}. Responsable : {PUBLISHER_NAME}, {CONTACT_EMAIL}.

1. **Sans compte.** Locapharm ne demande ni inscription ni identité.
2. **Position.** Si vous l'autorisez, votre position sert à classer les pharmacies. Elle est traitée sur votre téléphone et l'application ne l'envoie pas à son éditeur. Vous pouvez refuser et choisir une ville.
3. **Données sur votre téléphone.** Favoris, réglages, recherches récentes et copie des données de pharmacies. Vous pouvez les effacer dans Réglages ou en désinstallant l'application.
4. **Services tiers.** La carte est fournie par OpenFreeMap (données OpenStreetMap) et les mises à jour par GitHub Pages. Comme tout serveur, ils reçoivent votre adresse IP et les fichiers demandés ; les tuiles demandées indiquent la zone de carte consultée.
5. **Actions à votre initiative.** Appeler, partager ou « Y aller » transmet les informations nécessaires à l'application que vous choisissez, soumise à sa propre politique.
6. **Pas de publicité ni de pistage.**
7. **Vos droits.** Vous pouvez demander l'accès, la rectification ou la suppression des informations que vous nous avez envoyées par message, à {CONTACT_EMAIL}.
8. **Enfants.** Service d'information générale, sans collecte visant les enfants.
9. **Modifications.** Toute évolution est publiée ici avant d'être appliquée.

Ajouts R2 (avant activation) : envoi du départ et de la destination au service d'itinéraire et à son prestataire, sans conservation par l'éditeur ; signalements (motif, texte, position de l'épingle, téléphone facultatif), hébergés chez Cloudflare, supprimés au plus tard après 90 jours ; base légale : consentement.

`{PUBLISHER_NAME}` et `{CONTACT_EMAIL}` sont des variables de build. La release de production échoue si elles sont vides.

# ANNEXE B : conditions d'utilisation

1. Locapharm est un service **d'information** gratuit. Il ne vend pas de médicaments et ne donne pas d'avis médical.
2. Les informations (positions, horaires, gardes, numéros) viennent de sources tierces datées et peuvent être inexactes. **Appelez avant de vous déplacer.**
3. En cas d'urgence vitale, contactez les services de secours.
4. L'éditeur n'est affilié à aucun ordre, ministère ni pharmacie, sauf mention vérifiable.
5. Les signalements doivent être exacts ; les envois abusifs sont bloqués.
6. Données cartographiques © contributeurs OpenStreetMap, licence ODbL. Code sous licence MIT. Marques citées : propriété de leurs titulaires.
7. Dans les limites permises par la loi, l'éditeur ne garantit ni la disponibilité ni l'exactitude du service ; rien ici ne limite les droits que la loi réserve à l'utilisateur.
8. Droit applicable : droit camerounais.

Ces textes sont des modèles : note dans `A_FAIRE_HUMAIN.md` la relecture par un juriste.

# ANNEXE C : avertissement affiché dans l'app
- FR : « Information indicative. Les gardes et horaires peuvent changer. Appelez la pharmacie avant de vous déplacer. Cette application ne remplace pas un avis médical. »
- EN : “For information only. Duty rosters and opening hours may change. Call the pharmacy before you travel. This app does not replace medical advice.”

# ANNEXE D : retrait et correction
Toute pharmacie peut demander une correction ou un retrait à {CONTACT_EMAIL}. Accusé sous 48 h ; vérification par rappel au numéro connu ; correction publiée et consignée dans `data/overrides/`.

# ANNEXE E : actions humaines prévisibles (initialiser `A_FAIRE_HUMAIN.md`)
1. Autorisation pour les gardes et personne responsable de leur mise à jour.
2. `CONTACT_EMAIL`, `PUBLISHER_NAME`.
3. Activer GitHub Pages (source : Actions) et la protection de `main`.
4. Lancer le script de signature et sauvegarder la clé.
5. Comptes Google Play et vérification développeur Android ; compte Apple Developer.
6. 12 testeurs au moins pendant 14 jours.
7. Comptes Cloudflare et OpenRouteService (R2).
8. Vérification terrain de 30 pharmacies par ville et des numéros d'urgence.
9. Recette sur téléphone réel, Android et iPhone.
10. Relecture juridique (loi 2024/017, conditions, politique).

# ANNEXE F : script de mesure de couverture (`scripts/data/measure_coverage.py`)
```python
#!/usr/bin/env python3
"""Mesure la couverture des pharmacies à Douala et Yaoundé (OSM et Overture).

Prérequis : pip install overturemaps
Usage     : python mesurer_couverture.py
Un seul appel Overpass par ville : ne pas lancer en boucle.
"""
import json
import subprocess
import urllib.parse
import urllib.request

# (ouest, sud, est, nord) : emprises approximatives, à ajuster au besoin
VILLES = {"douala": (9.62, 3.95, 9.85, 4.15), "yaounde": (11.42, 3.75, 11.62, 3.97)}


def resume(fiches):
    """fiches : liste de tuples (a_un_nom, a_un_telephone, a_des_horaires)."""
    n = len(fiches)
    totaux = [sum(f[i] for f in fiches) for i in range(3)]
    detail = ", ".join(
        f"{libelle} {t} ({100 * t // n if n else 0} %)"
        for libelle, t in zip(("nom", "téléphone", "horaires"), totaux)
    )
    return f"{n} pharmacies : {detail}"


def lire_osm(data):
    fiches = []
    for e in data["elements"]:
        t = e.get("tags", {})
        fiches.append((bool(t.get("name")),
                       bool(t.get("phone") or t.get("contact:phone")),
                       bool(t.get("opening_hours"))))
    return fiches


def lire_overture(geojson):
    fiches = []
    for f in geojson["features"]:
        p = f.get("properties", {})
        categorie = json.dumps([p.get("basic_category"), p.get("taxonomy"),
                                p.get("categories")]).lower()
        if "pharmacy" in categorie or "drugstore" in categorie or "drug_store" in categorie:
            fiches.append((bool((p.get("names") or {}).get("primary")),
                           bool(p.get("phones")), False))
    return fiches


def osm(o, s, e, n):
    q = f'[out:json][timeout:60];nwr["amenity"="pharmacy"]({s},{o},{n},{e});out tags;'
    req = urllib.request.Request(
        "https://overpass-api.de/api/interpreter",
        data=urllib.parse.urlencode({"data": q}).encode(),
        headers={"User-Agent": "locapharm-mesure/0.1"})
    with urllib.request.urlopen(req, timeout=90) as r:
        return lire_osm(json.load(r))


def overture(ville, bbox):
    fichier = f"overture_{ville}.geojson"
    subprocess.run(["overturemaps", "download", "--bbox=" + ",".join(map(str, bbox)),
                    "-f", "geojson", "--type=place", "-o", fichier], check=True)
    with open(fichier, encoding="utf-8") as h:
        return lire_overture(json.load(h))


if __name__ == "__main__":
    for ville, bbox in VILLES.items():
        for source, fonction in (("OSM", lambda: osm(*bbox)),
                                 ("Overture", lambda: overture(ville, bbox))):
            try:
                print(f"{ville} / {source} : {resume(fonction())}")
            except Exception as err:  # une source en échec ne bloque pas l'autre
                print(f"{ville} / {source} : ÉCHEC ({err})")
```

---

# DERNIÈRE CONSIGNE
Commence maintenant par § 0.6. Ne pose aucune question. Avance jusqu'à la dernière tâche réalisable, puis livre `docs/LIVRAISON.md`.
