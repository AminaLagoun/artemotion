// Contour du corps dessiné derrière les thèmes du corps et des sens. Centré sur (0, 0).
// Il prête deux choses à carte.js : SILHOUETTE (les dimensions) et dessinerSilhouette (le dessin).
(() => {
  // Moitié droite, du sommet du crâne à l'entrejambe ; la moitié gauche est son reflet.
  const MOITIE = [
    [0, -3300], [290, -3245], [480, -3040], [520, -2760], [465, -2430], [330, -2200], [225, -2100],
    [235, -1960], [520, -1865], [950, -1825], [1600, -1790], [2250, -1790], [2520, -1810],
    [2650, -1930], [2770, -1960], [2800, -1890], [2760, -1810],
    [3000, -1790], [3120, -1720], [3080, -1630], [2820, -1545], [2520, -1520],
    [2000, -1420], [1350, -1340], [930, -1230], [820, -900], [710, -350], [760, 0], [850, 420],
    [840, 900], [730, 1600], [735, 1950], [610, 2500], [470, 2960], [560, 3130], [690, 3240], [600, 3300],
    [290, 3300], [215, 3180], [225, 2940], [170, 2300], [190, 1850], [120, 1200], [0, 760],
  ];
  // Le contour entier : la moitié droite, puis la même en miroir (x devient -x).
  const POINTS = [...MOITIE, ...MOITIE.slice(1, -1).reverse().map(([x, y]) => [-x, y])];

  window.SILHOUETTE = { l: 3120, h: 3300 }; // demi-largeur et demi-hauteur

  /** Courbe fermée et lisse passant par tous les points (Catmull-Rom). */
  window.dessinerSilhouette = (g, epaisseur) => {
    const p = (i) => POINTS[(i + POINTS.length) % POINTS.length];
    g.clear().moveTo(...p(0));
    for (let i = 0; i < POINTS.length; i++) {
      const [a, b, c, d] = [p(i - 1), p(i), p(i + 1), p(i + 2)];
      g.bezierCurveTo(b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6, c[0] - (d[0] - b[0]) / 6,
        c[1] - (d[1] - b[1]) / 6, c[0], c[1]);
    }
    g.closePath().stroke({ width: epaisseur, color: '#84541f', alpha: 0.75, join: 'round' });
  };
})();
