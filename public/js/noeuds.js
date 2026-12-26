/* global PIXI */
// Dessin des éléments de la carte. Chaque fonction renvoie un conteneur centré sur (0, 0).
// Il utilise PIXI, et prête deux choses à carte.js : dessinerNoeud et NOM_MAX.
(() => {
  // Police, couleurs et marges communes.
  const POLICE = 'Bricolage, system-ui, sans-serif';
  const ENCRE = '#17181c';
  const GRIS = '#5a5e68';
  const MARGE = 14;
  const NOM_MAX = 84; // hauteur maximale d'un nom de thème à l'écran, en pixels
  // Finesse de l'écran : 2 ou plus sur les écrans très nets.
  const PIXELS = Math.min(window.devicePixelRatio || 1, 2);
  // Un téléphone a peu de mémoire graphique : trop de finesse y fait planter la page.
  const FINESSE = PIXELS * (window.matchMedia('(pointer: coarse)').matches ? 1 : 2);

  // Fabrique un texte dessinable. `options` complète ou remplace le style de base.
  function texte(contenu, taille, options = {}, resolution = FINESSE) {
    return new PIXI.Text({
      text: contenu,
      resolution,
      style: { fontFamily: POLICE, fontSize: taille, fill: ENCRE, lineHeight: Math.round(taille * 1.25), ...options },
    });
  }

  // Raccourcit un texte trop long avec « … ».
  const couper = (s, max) => (s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s);

  /** Empile des éléments dans un carton rectangulaire. */
  function carton(elements, { fond, largeur, bordure }) {
    const noeud = new PIXI.Container();
    let y = MARGE;
    for (const el of elements) {
      el.position.set(MARGE, y);
      y += el.height + 5;
    }
    const l = largeur || Math.max(...elements.map((e) => e.width)) + MARGE * 2;
    const h = y - 5 + MARGE;
    const cadre = new PIXI.Graphics()
      .rect(3, 4, l, h).fill({ color: ENCRE, alpha: 0.13 })
      .rect(0, 0, l, h).fill(fond).stroke({ width: 1, color: bordure });
    noeud.addChild(cadre, ...elements);
    noeud.pivot.set(l / 2, h / 2);
    noeud.taille = { l, h };
    return noeud;
  }

  // Style des textes longs : retour à la ligne automatique.
  const style = { wordWrap: true, wordWrapWidth: 188, breakWords: true };

  // Une fonction de dessin par type d'élément.
  const dessins = {
    // Thème : son nom en couleur, sans carton.
    theme(n) {
      const t = texte(n.lignes.join('\n'), n.police, {
        fontWeight: ['800', '700', '600'][n.niveau - 1], letterSpacing: -n.police / 90, lineHeight: n.police, fill: n.couleur,
        padding: 12, align: 'center',
      }, Math.min(FINESSE, (NOM_MAX * PIXELS) / n.police)); // inutile d'être plus fin que l'affichage
      const l = t.width + 24;
      const h = t.height + 12;
      t.anchor.set(0.5);
      t.position.set(l / 2, h / 2);
      const noeud = new PIXI.Container();
      noeud.addChild(new PIXI.Graphics().roundRect(0, 0, l, h, 20).fill('#eceef1'), t);
      noeud.pivot.set(l / 2, h / 2);
      noeud.taille = { l, h };
      return noeud;
    },

    // Œuvre : carton blanc avec titre, auteur, date et support.
    oeuvre: (n) => carton([
      texte(couper(n.titre, 60), 17, { ...style, fontWeight: '700' }),
      texte(couper(`${n.auteur}, ${n.date}`, 60), 14, style),
      texte(n.support, 13, { fill: GRIS }),
    ], { fond: '#ffffff', bordure: '#c9cdd4' }),

    // Post : carton sombre avec titre, image ou extrait, et auteur.
    post(n) {
      const elements = [texte(couper(n.titre, 60), 16, { ...style, fontWeight: '700', fill: '#ffffff' })];
      const extrait = n.contenu === 'lien' ? n.url : n.texte;
      if (n.image) {
        const place = new PIXI.Container();
        place.addChild(new PIXI.Graphics().rect(0, 0, 188, 110).fill('#3a3d47'));
        elements.unshift(place);
        chargerImage(`/uploads/${n.image}`, place);
      } else if (extrait) {
        elements.push(texte(couper(extrait, 90), 14, { ...style, fill: '#e4e6ea' }));
      }
      elements.push(texte(`Post de ${n.auteur}`, 13, { ...style, fill: '#b9bdc7' }));
      return carton(elements, { fond: '#24262d', bordure: '#24262d', largeur: 188 + MARGE * 2 });
    },

    // Commentaire : carton jaune, comme une note.
    comment: (n) => carton([
      texte(couper(n.texte, 110), 15, style),
      texte(n.auteur, 13, { ...style, fill: '#5f5a3c' }),
    ], { fond: '#fbf0b2', bordure: '#dccd77' }),
  };

  /** Remplit la place réservée, image recadrée au centre. */
  function chargerImage(src, place) {
    const image = new Image();
    image.onload = () => {
      if (place.destroyed) return;
      const sprite = new PIXI.Sprite(PIXI.Texture.from(image));
      const echelle = Math.max(188 / image.width, 110 / image.height);
      sprite.scale.set(echelle);
      sprite.position.set((188 - image.width * echelle) / 2, (110 - image.height * echelle) / 2);
      const masque = new PIXI.Graphics().rect(0, 0, 188, 110).fill('#ffffff');
      place.addChild(masque, sprite);
      sprite.mask = masque;
    };
    image.src = src;
  }

  // « window » rend ces noms utilisables par les autres scripts de la page.
  window.dessinerNoeud = (n) => dessins[n.type](n);
  window.NOM_MAX = NOM_MAX;
})();
