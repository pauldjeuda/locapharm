// Exécuté avant le premier rendu : applique le thème sans flash (CSP : script de même origine).
(function () {
  try {
    var t = localStorage.getItem('lp.theme') || 'auto';
    var dark = t === 'dark' || (t === 'auto' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    var el = document.documentElement;
    if (dark) el.classList.add('dark');
    var m = document.querySelector('meta[name="theme-color"]');
    if (m) m.setAttribute('content', dark ? '#181c20' : '#3f5a36');
    var s = JSON.parse(localStorage.getItem('lp.settings') || '{}');
    if (s.lang) el.setAttribute('lang', s.lang);
  } catch (e) {
    /* thème par défaut */
  }
})();
