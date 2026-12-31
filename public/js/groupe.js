// Fait de la place autour d'un thème ouvert : ses œuvres, sa frise s'il en a une, puis les thèmes liés se rangent
// près de lui ; les autres éléments s'écartent.
// Rien n'est dessiné ni enregistré ici : ce fichier calcule des places, et carte.js les affiche.
// Il utilise poserFrise (frise.js), et prête une fonction à carte.js : regrouper.
/* global poserFrise */
(() => {
  const ECART = 26; // espace entre deux cartons
  const PAS = 15; // distance parcourue à chaque essai pour écarter un élément
  // Hauteur des lettres, sur la carte, du thème ouvert et des thèmes liés : plus petites, elles les laissent se rapprocher
  // (LETTRES), et largeur à ne pas dépasser sur un écran étroit (ETROIT).
  const ETROIT = 760;
  const LETTRES = { theme: 92, lie: 60 };

  // Range des œuvres en lignes de même longueur.
  function enLignes(oeuvres, parLigne) {
    const lignes = [];
    for (let i = 0; i < oeuvres.length; i += parLigne) lignes.push(oeuvres.slice(i, i + parLigne));
    return lignes;
  }

  /**
   * Pose les lignes d'œuvres une fois sous le thème, une fois au-dessus. Avec une frise, toutes vont au-dessus :
   * leurs traits ne croisent pas les époques. Renvoie le cadre du tout.
   */
  function poserOeuvres(theme, frise, oeuvres, parLigne, places, echelle) {
    const [l, h] = [theme.vue.taille.l * echelle, theme.vue.taille.h * echelle];
    let haut = (frise ? frise.haut : theme.y - h / 2) - ECART;
    let bas = (frise ? frise.bas : theme.y + h / 2) + ECART;
    let largeur = frise ? Math.max(l, frise.largeur) : l;
    enLignes(oeuvres, parLigne).forEach((ligne, rang) => {
      const hauteur = Math.max(...ligne.map((o) => o.vue.taille.h));
      const longueur = ligne.reduce((s, o) => s + o.vue.taille.l + ECART, -ECART);
      const dessous = !frise && rang % 2 === 0;
      const y = dessous ? bas + hauteur / 2 : haut - hauteur / 2;
      if (dessous) bas += hauteur + ECART; else haut -= hauteur + ECART;
      let x = theme.x - longueur / 2;
      for (const o of ligne) {
        places.set(o.cle, { x: x + o.vue.taille.l / 2, y });
        x += o.vue.taille.l + ECART;
      }
      largeur = Math.max(largeur, longueur);
    });
    return { x: theme.x, y: (haut + bas) / 2, l: largeur + ECART * 2, h: bas - haut };
  }

  // Deux boîtes { x, y, l, h } se touchent-elles ? (x et y : le centre)
  const touche = (a, b) => Math.abs(a.x - b.x) < (a.l + b.l) / 2 && Math.abs(a.y - b.y) < (a.h + b.h) / 2;

  /**
   * Serre les thèmes liés autour du cadre, chacun du côté où il est sur la carte : à la première place libre, en spirale.
   * Sur un écran étroit, ils se rangent plutôt au-dessus et en dessous. Renvoie le cadre agrandi.
   */
  function poserLies(lies, cadre, echelles, places, etroit) {
    const poses = [cadre];
    const distance = (n) => Math.hypot(n.x - cadre.x, n.y - cadre.y);
    for (const n of [...lies].sort((a, b) => distance(a) - distance(b))) {
      const [l, h] = [n.vue.taille.l * echelles.get(n.cle) + ECART, n.vue.taille.h * echelles.get(n.cle) + ECART / 2];
      const d = distance(n) || 1;
      const depart = {
        x: cadre.x + (etroit ? 0 : ((n.x - cadre.x) / d) * (cadre.l + l) / 2),
        y: cadre.y + ((n.y - cadre.y) / d) * (cadre.h + h) / 2,
      };
      const place = { ...depart, l, h };
      const deborde = () => etroit && Math.abs(place.x - cadre.x) + l / 2 > Math.max(cadre.l, ETROIT, l) / 2;
      for (let i = 1; deborde() || poses.some((p) => touche(p, place)); i++) {
        const rayon = 9 * Math.sqrt(i);
        place.x = depart.x + Math.cos(i * 2.4) * rayon * (etroit ? 1 : 1.5);
        place.y = depart.y + Math.sin(i * 2.4) * rayon;
      }
      poses.push(place);
      places.set(n.cle, { x: place.x, y: place.y });
    }
    const bord = (axe, taille, sens) => sens * Math.max(...poses.map((p) => sens * p[axe] + p[taille] / 2));
    const [gauche, droite, haut, bas] = [bord('x', 'l', -1), bord('x', 'l', 1), bord('y', 'h', -1), bord('y', 'h', 1)];
    return { x: (gauche + droite) / 2, y: (haut + bas) / 2, l: droite - gauche, h: bas - haut };
  }

  /** Éloigne chaque élément du centre, du plus proche au plus lointain, jusqu'à ce qu'il ne touche plus rien. */
  function ecarter(autres, cadre, places) {
    const occupes = [cadre];
    const distance = (n) => Math.hypot(n.x - cadre.x, n.y - cadre.y);
    for (const n of [...autres].sort((a, b) => distance(a) - distance(b))) {
      const { l, h } = n.vue.taille;
      const d = distance(n) || 1;
      const sens = { x: (n.x - cadre.x) / d || 1, y: (n.y - cadre.y) / d };
      const place = { x: n.x, y: n.y, l, h };
      while (occupes.some((o) => touche(o, place))) { place.x += sens.x * PAS; place.y += sens.y * PAS; }
      occupes.push(place);
      if (place.x !== n.x || place.y !== n.y) places.set(n.cle, { x: place.x, y: place.y });
    }
  }

  /**
   * Disposition autour d'un thème : `membres` (les clés de ses œuvres et des thèmes de sa frise), `lies` (les clés des
   * thèmes liés rapprochés), `echelles` (clé -> taille du nom), `places` (clé -> place à l'écran), `frise` et `cadre`.
   * Renvoie null si le thème n'a ni œuvre, ni frise, ni thème lié : rien ne bouge.
   */
  window.regrouper = (theme, noeuds, parLigne, voisins) => {
    const tous = [...noeuds.values()];
    const oeuvres = tous.filter((n) => n.type === 'oeuvre' && n.themes.includes(theme.cle));
    if (!oeuvres.length && !theme.frise && !voisins.length) return null;
    const places = new Map();
    const frise = theme.frise && poserFrise(theme, noeuds, places);
    const membres = new Set([...oeuvres.map((o) => o.cle), ...(frise ? frise.cles : [])]);
    const lies = voisins.filter((n) => !membres.has(n.cle));
    const echelles = new Map(lies.map((n) => [n.cle, Math.min(1, LETTRES.lie / n.police)]));
    if (!frise) echelles.set(theme.cle, Math.min(1, LETTRES.theme / theme.police)); // la frise règle elle-même ses noms
    const oeuvresPosees = poserOeuvres(theme, frise, oeuvres, parLigne, places, echelles.get(theme.cle) || 1);
    const cadre = poserLies(lies, oeuvresPosees, echelles, places, parLigne < 3);
    const ranges = new Set([theme.cle, ...membres, ...lies.map((n) => n.cle)]);
    ecarter(tous.filter((n) => n.type !== 'oeuvre' && !ranges.has(n.cle)), cadre, places);
    return { theme, membres, lies: new Set(lies.map((n) => n.cle)), echelles, places, frise, cadre };
  };
})();
