/* global PIXI */
// Frise chronologique : range les petits thèmes d'un thème ouvert le long d'une ligne du temps.
// Au survol, carte.js montre la même frise en plus petit.
// Les époques et leur ordre viennent de config/hierarchie.json (« frises »).
// Il utilise PIXI, et prête deux fonctions : poserFrise (à groupe.js et carte.js) et dessinerFrise (à carte.js).
(() => {
  const PAS = 182; // distance entre deux époques
  const ECHELLE = 0.5; // les noms sont réduits, pour que la frise tienne à l'écran
  const TITRE = 0.6; // le nom du thème ouvert aussi
  const TIGE = 34; // entre la ligne et un nom placé au-dessus
  const ETIQUETTE = 62; // hauteur gardée sous la ligne pour l'époque

  /**
   * Calcule la frise sous le nom du thème et ajoute la place de chaque thème à `places`.
   * `sommet` est le haut de la frise sans le nom du thème ; `haut` le compte.
   * Les noms sont tantôt au-dessus, tantôt au-dessous de la ligne ; deux thèmes d'une même époque se font face.
   */
  window.poserFrise = (theme, noeuds, places) => {
    const haut = theme.y - (theme.vue.taille.h / 2) * TITRE;
    const depart = theme.y + (theme.vue.taille.h / 2) * TITRE + TIGE;
    const epoques = theme.frise.map(({ periode, themes }) => ({ periode, themes: themes.map((cle) => noeuds.get(cle)) }));
    const hauteur = Math.max(...epoques.flatMap((e) => e.themes).map((n) => n.vue.taille.h)) * ECHELLE;
    const y = depart + hauteur + TIGE;
    const debut = theme.x - ((epoques.length - 1) * PAS) / 2;
    const reperes = epoques.map(({ periode, themes }, rang) => {
      const x = debut + rang * PAS;
      themes.forEach((n, i) => {
        const h = n.vue.taille.h * ECHELLE;
        const dessus = (rang + i) % 2 === 0;
        places.set(n.cle, { x, y: dessus ? y - TIGE - h / 2 : y + ETIQUETTE + h / 2 });
      });
      return { x, periode, couleur: themes[0].couleur, tige: themes.some((n, i) => (rang + i) % 2 === 0) };
    });
    return {
      y, reperes, cles: epoques.flatMap((e) => e.themes.map((n) => n.cle)),
      echelleDe: (n) => (n === theme ? TITRE : ECHELLE),
      largeur: epoques.length * PAS, haut, sommet: depart, bas: y + ETIQUETTE + hauteur,
    };
  };

  /** Dessine la ligne du temps, un repère et le nom de chaque époque. */
  window.dessinerFrise = ({ y, reperes }) => {
    const dessin = new PIXI.Container();
    const ligne = new PIXI.Graphics();
    const [premier, dernier] = [reperes[0], reperes[reperes.length - 1]];
    const bout = dernier.x + PAS * 0.42;
    ligne.moveTo(premier.x - PAS * 0.42, y).lineTo(bout, y).stroke({ width: 5, color: premier.couleur });
    ligne.moveTo(bout - 18, y - 12).lineTo(bout, y).lineTo(bout - 18, y + 12).stroke({ width: 5, color: premier.couleur });
    dessin.addChild(ligne);
    for (const { x, periode, couleur, tige } of reperes) {
      if (tige) ligne.moveTo(x, y).lineTo(x, y - TIGE).stroke({ width: 2, color: couleur });
      ligne.circle(x, y, 10).fill('#ffffff').stroke({ width: 5, color: couleur });
      const texte = new PIXI.Text({
        text: periode, resolution: 2,
        style: { fontFamily: 'Bricolage, system-ui, sans-serif', fontSize: 27, fontWeight: '600', fill: '#17181c' },
      });
      texte.anchor.set(0.5, 0);
      texte.position.set(x, y + 18);
      dessin.addChild(texte);
    }
    return dessin;
  };
})();
