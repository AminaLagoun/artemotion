// Fait de la place autour d'un thème ouvert : ses œuvres, et sa frise s'il en a une, se rangent près de lui ;
// les autres éléments s'écartent.
// Rien n'est dessiné ni enregistré ici : ce fichier calcule des places, et carte.js les affiche.
// Il utilise poserFrise (frise.js), et prête une fonction à carte.js : regrouper.
/* global poserFrise */
(() => {
  const ECART = 26; // espace entre deux cartons
  const PAS = 15; // distance parcourue à chaque essai pour écarter un élément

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
  function poserOeuvres(theme, frise, oeuvres, parLigne, places) {
    const { l, h } = theme.vue.taille;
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

  /** Éloigne chaque élément du centre, du plus proche au plus lointain, jusqu'à ce qu'il ne touche plus rien. */
  function ecarter(autres, cadre, places) {
    const occupes = [cadre];
    const distance = (n) => Math.hypot(n.x - cadre.x, n.y - cadre.y);
    for (const n of [...autres].sort((a, b) => distance(a) - distance(b))) {
      const { l, h } = n.vue.taille;
      const d = distance(n) || 1;
      const sens = { x: (n.x - cadre.x) / d || 1, y: (n.y - cadre.y) / d };
      const place = { x: n.x, y: n.y, l, h };
      const libre = () => occupes.every((o) => Math.abs(o.x - place.x) >= (o.l + l) / 2
        || Math.abs(o.y - place.y) >= (o.h + h) / 2);
      while (!libre()) { place.x += sens.x * PAS; place.y += sens.y * PAS; }
      occupes.push(place);
      if (place.x !== n.x || place.y !== n.y) places.set(n.cle, { x: place.x, y: place.y });
    }
  }

  /**
   * Disposition autour d'un thème : `membres` (les clés de ses œuvres et des thèmes de sa frise),
   * `places` (clé -> place à l'écran), `frise` et `cadre`.
   * Renvoie null si le thème n'a ni œuvre ni frise : rien ne bouge.
   */
  window.regrouper = (theme, noeuds, parLigne) => {
    const tous = [...noeuds.values()];
    const oeuvres = tous.filter((n) => n.type === 'oeuvre' && n.themes.includes(theme.cle));
    if (!oeuvres.length && !theme.frise) return null;
    const places = new Map();
    const frise = theme.frise && poserFrise(theme, noeuds, places);
    const membres = new Set([...oeuvres.map((o) => o.cle), ...(frise ? frise.cles : [])]);
    const cadre = poserOeuvres(theme, frise, oeuvres, parLigne, places);
    ecarter(tous.filter((n) => n !== theme && n.type !== 'oeuvre' && !membres.has(n.cle)), cadre, places);
    return { theme, membres, places, frise, cadre };
  };
})();
