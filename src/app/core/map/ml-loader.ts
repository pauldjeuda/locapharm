type Maplibre = typeof import('maplibre-gl');

let loaded: Promise<Maplibre> | undefined;

/**
 * Charge MapLibre une seule fois et lui indique où trouver son worker.
 * Sans cela, le bundler déplace le code et le worker (`maplibre-gl-worker.mjs`) devient introuvable : la carte reste vide.
 * Les fichiers sont copiés dans `assets/maplibre/` par angular.json (même origine, aucun réseau).
 */
export function loadMaplibre(): Promise<Maplibre> {
  // Feuille de style de la carte (marqueurs, attribution, conteneur) : chargée avec la carte, pas au démarrage.
  if (!document.querySelector('link[data-maplibre-css]')) {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = new URL('maplibre-gl.css', document.baseURI).href;
    link.dataset['maplibreCss'] = '';
    document.head.appendChild(link);
  }
  loaded ??= import('maplibre-gl').then((ml) => {
    ml.setWorkerUrl(new URL('assets/maplibre/maplibre-gl-worker.mjs', document.baseURI).href);
    return ml;
  });
  return loaded;
}
