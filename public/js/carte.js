/* global PIXI, NOM_MAX, dessinerNoeud, dessinerSilhouette, SILHOUETTE, regrouper, poserFrise, dessinerFrise, ecarterNoms */
// Carte interactive. Ce fichier s'exécute dans le navigateur de la personne, pas sur le serveur.
// Tout est dans une fonction lancée aussitôt, pour ne pas mélanger ses noms avec ceux des autres scripts.
//
// Il utilise :
// - PIXI : la bibliothèque qui dessine vite, avec la carte graphique ;
// - dessinerNoeud et NOM_MAX (noeuds.js) : le dessin de chaque élément ;
// - dessinerSilhouette et SILHOUETTE (silhouette.js) : le contour du corps ;
// - regrouper (groupe.js) : les places des œuvres, de la frise et des thèmes liés autour d'un thème ouvert ;
// - poserFrise et dessinerFrise (frise.js) : la ligne du temps d'un thème ;
// - ecarterNoms (ecarts.js) : pousse les noms qui se chevauchent ;
// - les adresses /api/… du serveur : les données, les déplacements et les traits.
// La page qui l'accueille est views/home/index.html.
(async () => {
  // Raccourci : $('scene') trouve l'élément de la page dont l'identifiant est « scene ».
  const $ = (id) => document.getElementById(id);
  const scene = $('scene');
  const connecte = Boolean(scene.dataset.connecte);
  const personnel = connecte && !scene.dataset.admin; // les thèmes et leurs traits ne changent que pour ce membre
  // Le membre s'est déconnecté, ou un autre a pris sa place : la carte oublie ses thèmes cliqués et ses filtres.
  const { membre } = scene.dataset;
  const precedent = sessionStorage.getItem('membre');
  if (precedent && precedent !== membre) ['cliques', 'themes'].forEach((cle) => sessionStorage.removeItem(cle));
  sessionStorage.setItem('membre', membre);
  // Vrai si la personne a demandé moins d'animations dans les réglages de son appareil.
  const immobile = window.matchMedia('(prefers-reduced-motion: reduce)');
  // Noms utilisés dans les messages, puis paires que l'on peut relier par un trait.
  const NOMS = { theme: 'le thème', oeuvre: 'l’œuvre', post: 'le post', comment: 'le commentaire' };
  const PAIRES = ['theme>theme', 'post>theme', 'comment>theme', 'comment>oeuvre'];

  const SEUIL_DETAIL = 0.42; // zoom à partir duquel tout s'affiche : œuvres et petits thèmes
  // Thèmes « discrets » : part de leur taille normale au repos, puis hauteurs minimales du nom à l'écran, en pixels.
  const FRISE_SURVOL = 860; // largeur de la petite frise montrée au survol, en pixels
  const DISCRET = { part: 0.35, repos: 8, survol: 24 };

  // ---------- Démarrage de Pixi ----------
  await document.fonts.load('700 16px Bricolage').catch(() => {});
  const app = new PIXI.Application();
  try {
    await app.init({
      resizeTo: scene, backgroundAlpha: 0, antialias: true, autoDensity: true,
      resolution: Math.min(window.devicePixelRatio || 1, 2), preference: 'webgl',
    });
  } catch (e) {
    console.error(e);
    return annoncer('La carte a besoin de WebGL, indisponible dans ce navigateur. Les œuvres restent accessibles dans le menu.');
  }
  app.canvas.setAttribute('role', 'img');
  app.canvas.setAttribute('aria-label', 'Carte des thèmes et des œuvres. '
    + 'La même information est disponible dans les pages Œuvres et Posts.');
  scene.append(app.canvas);
  if (window.matchMedia('(pointer: coarse)').matches) app.ticker.maxFPS = 30; // ménage les téléphones
  app.canvas.addEventListener('webglcontextlost', () => {
    annoncer('La carte a manqué de mémoire. Rechargez la page, ou passez par le menu « Thèmes ».');
  });

  // `monde` contient tout ce qui bouge et zoome. Ses couches vont de l'arrière vers l'avant :
  // corps, fils, frise, éléments, pastilles.
  const monde = new PIXI.Container();
  const silhouette = new PIXI.Graphics(); // contour du corps, sous tout le reste
  silhouette.visible = false;
  const fils = new PIXI.Graphics();
  const coucheFrise = new PIXI.Container(); // ligne du temps d'un thème ouvert ou survolé
  const coucheNoeuds = new PIXI.Container();
  const couchePastilles = new PIXI.Container();
  monde.addChild(silhouette, fils, coucheFrise, coucheNoeuds, couchePastilles);
  app.stage.addChild(monde);
  app.stage.eventMode = 'static';
  app.stage.hitArea = { contains: () => true };

  // ---------- Données ----------
  let noeuds = new Map(); // clé -> données + { vue, visible }
  let detail = false; // zoom assez fort pour tout montrer
  let zoomAffiche = 0;
  let survole = null; // élément sous le pointeur
  let ouvert = null; // clé de l'élément affiché dans le panneau
  let groupe = null; // œuvres, frise et thèmes liés rangés autour du thème ouvert, et éléments écartés : voir groupe.js
  let traits = []; // tous les fils à dessiner : { a, b, couleur, largeur, donnees? }

  // Demande quelque chose au serveur. En cas de refus, le message du serveur devient une erreur à afficher.
  async function api(url, options) {
    const r = await fetch(url, options);
    if (r.ok) return r.status === 204 || r.status === 201 ? null : r.json();
    const corps = await r.json().catch(() => ({}));
    throw new Error(corps.erreur || 'La connexion au serveur a échoué. Réessayez.');
  }

  // Charge ou recharge toute la carte : vide le dessin, crée chaque élément, puis la liste des fils.
  async function charger() {
    const donnees = await api('/api/carte');
    viderFrise(); // sinon sa couche serait détruite avec les éléments
    coucheNoeuds.removeChildren().forEach((v) => v.destroy({ children: true }));
    couchePastilles.removeChildren().forEach((v) => v.destroy({ children: true }));
    noeuds = new Map(donnees.noeuds.map((n) => [n.cle, n]));
    survole = null;
    silhouette.visible = donnees.silhouette;
    if (connecte) $('retablir').hidden = !donnees.personnelle;

    // Les thèmes restent sous les cartons : leur fond masque les fils, pas les autres éléments.
    for (const n of [...noeuds.values()].sort((a, b) => (b.type === 'theme') - (a.type === 'theme'))) {
      n.vue = dessinerNoeud(n);
      n.vue.position.set(n.x, n.y);
      n.vue.eventMode = 'static';
      n.vue.cursor = 'pointer';
      n.vue.on('pointerdown', (e) => saisir(e, n));
      n.vue.on('pointerover', () => survoler(n));
      n.vue.on('pointerout', () => survoler(null));
      n.vue.alpha = 0;
      coucheNoeuds.addChild(n.vue);
    }

    // Trois sortes de fils : un élément et ses thèmes, les relations automatiques, les traits tracés à la main.
    traits = [];
    for (const n of noeuds.values()) {
      for (const t of n.themes || []) traits.push({ a: n, b: noeuds.get(t), couleur: noeuds.get(t).couleur, largeur: 3 });
      if (n.parent) traits.push({ a: n, b: noeuds.get(n.parent), couleur: '#8a8e99', largeur: 2 });
    }
    for (const r of donnees.relations) {
      const [a, b] = [noeuds.get(r.a), noeuds.get(r.b)];
      traits.push({ a, b, couleur: a.couleur, largeur: 5, relation: true });
    }
    for (const l of donnees.traits) {
      const a = noeuds.get(l.source);
      const b = noeuds.get(l.cible);
      const trait = { a, b, couleur: b.couleur || '#17181c', largeur: 3, donnees: l };
      trait.pastille = pastille(trait);
      couchePastilles.addChild(trait.pastille);
      traits.push(trait);
    }
    traits.forEach((t, i) => { t.graine = i * 1.7; t.sens = i % 2 ? 1 : -1; });
    groupe = null;
    regrouperOuvert();
    filtrer();
  }

  // ---------- Fils ----------
  // Petit rond au milieu d'un trait tracé à la main : on clique dessus pour voir son contenu.
  function pastille(trait) {
    const g = new PIXI.Graphics().circle(0, 0, 9).fill('#ffffff').stroke({ width: 3, color: trait.couleur });
    if (trait.donnees.type !== 'aucun') g.circle(0, 0, 4).fill(trait.couleur);
    g.hitArea = new PIXI.Circle(0, 0, 20);
    g.eventMode = 'static';
    g.cursor = 'pointer';
    g.on('pointertap', () => ouvrirTrait(trait));
    g.on('pointerdown', (e) => e.stopPropagation());
    return g;
  }

  /** Chaque fil est une courbe qui oscille doucement, avec un brin clair par-dessus. */
  function dessinerFils(temps) {
    fils.clear();
    for (const t of traits) {
      if (!t.visible) continue;
      const alpha = Math.min(t.alpha, t.a.vue.alpha * 1.2, t.b.vue.alpha * 1.2);
      const { x: ax, y: ay } = t.a.vue;
      const { x: bx, y: by } = t.b.vue;
      const dx = bx - ax;
      const dy = by - ay;
      const d = Math.hypot(dx, dy) || 1;
      const oscille = immobile.matches ? 0 : Math.sin(temps / 1400 + t.graine) * 5;
      const fleche = t.sens * Math.min(d * 0.13, 60) + oscille;
      const cx = (ax + bx) / 2 - (dy / d) * fleche;
      const cy = (ay + by) / 2 + (dx / d) * fleche;
      fils.moveTo(ax, ay).quadraticCurveTo(cx, cy, bx, by).stroke({ width: t.largeur, color: t.couleur, alpha });
      if (t.largeur > 2 && !t.relation) {
        fils.moveTo(ax, ay).quadraticCurveTo(cx, cy, bx, by).stroke({ width: 0.8, color: '#ffffff', alpha: 0.6 * alpha });
      }
      if (t.pastille) t.pastille.position.set((ax + 2 * cx + bx) / 4, (ay + 2 * cy + by) / 4);
    }
  }
  // Exécuté à chaque image, plusieurs dizaines de fois par seconde : fondus et mouvement des fils.
  app.ticker.add(() => {
    if (monde.scale.x !== zoomAffiche) filtrer();
    for (const n of noeuds.values()) {
      const ecart = n.alpha - n.vue.alpha;
      n.vue.alpha = immobile.matches || Math.abs(ecart) < 0.02 ? n.alpha : n.vue.alpha + ecart * 0.2;
      if (n.discret) agrandir(n);
      if (n.vers) glisser(n);
    }
    dessinerFils(performance.now());
  });

  // ---------- Filtre par thème ----------
  // Cases des filtres. sessionStorage retient les choix tant que l'onglet reste ouvert.
  const cases = [...$('filtres').querySelectorAll('input')];
  const memorises = JSON.parse(sessionStorage.getItem('themes') || '[]');
  cases.forEach((c) => { c.checked = memorises.includes(c.value); });

  // Vrai si les deux bouts du fil sont de ce type.
  const estTrait = (t, type) => t.a.type === type && t.b.type === type;

  /** Éléments retenus par le filtre. Sans case cochée, tout est retenu. */
  function choisirRetenus(coches) {
    const retenus = new Set();
    for (const n of noeuds.values()) {
      if (!coches.size || coches.has(n.cle) || (n.themes || []).some((t) => coches.has(t))) retenus.add(n.cle);
    }
    // Un post ou un commentaire suit l'élément retenu auquel il est rattaché.
    for (let avant = -1; avant !== retenus.size;) {
      avant = retenus.size;
      for (const t of traits) {
        if (['post', 'comment'].includes(t.a.type) && retenus.has(t.b.cle)) retenus.add(t.a.cle);
      }
    }
    return retenus;
  }

  /** Un élément est-il montré, selon le zoom, le filtre et l'élément regardé ? */
  function estMontre(n, coches, proches) {
    if (groupe && n.type === 'oeuvre') return groupe.membres.has(n.cle);
    if (detail || (proches && proches.has(n.cle) && n.type !== 'oeuvre')) return true;
    if (n.type === 'theme') return n.niveau < 3 || coches.has(n.cle) || cliques.has(n.cle);
    if (n.type === 'oeuvre') return coches.size > 0;
    return !n.parent || estMontre(noeuds.get(n.parent), coches, proches);
  }

  // Transparence d'un élément : 1 bien visible, 0 invisible.
  function opacite(n, retenu, proches) {
    if (trace && trace.premier === n) return 0.55;
    if (!retenu) return 0.22;
    return proches && !proches.has(n.cle) ? 0.15 : 1;
  }

  // Applique la visibilité et la transparence à chaque élément.
  function afficherNoeuds(coches, retenus, proches) {
    for (const n of noeuds.values()) {
      const retenu = retenus.has(n.cle);
      n.vue.visible = (retenu || n.type === 'theme') && estMontre(n, coches, proches);
      n.alpha = opacite(n, retenu, proches);
      if (!n.vue.visible) n.vue.alpha = 0;
    }
  }

  // Un fil s'efface presque quand on regarde un élément auquel il n'est pas relié.
  function opaciteTrait(t, centre) {
    if (centre) return t.a === centre || t.b === centre ? 1 : 0.06;
    return t.relation ? 0.5 : 1;
  }

  // Applique la visibilité et la transparence à chaque fil.
  function afficherTraits(coches, retenus, centre) {
    for (const t of traits) {
      const retenu = estTrait(t, 'theme')
        ? !coches.size || coches.has(t.a.cle) || coches.has(t.b.cle)
        : retenus.has(t.a.cle) && retenus.has(t.b.cle);
      t.visible = retenu && t.a.vue.visible && t.b.vue.visible;
      t.alpha = opaciteTrait(t, centre);
      if (t.pastille) { t.pastille.visible = t.visible; t.pastille.alpha = t.alpha; }
    }
  }

  /** Recalcule ce qui est visible, après un changement de filtre, de zoom ou d'élément regardé. */
  function filtrer() {
    const coches = new Set(cases.filter((c) => c.checked).map((c) => c.value));
    sessionStorage.setItem('themes', JSON.stringify([...coches]));
    $('tout').hidden = coches.size === 0;

    zoomAffiche = monde.scale.x;
    detail = zoomAffiche >= SEUIL_DETAIL;
    if (silhouette.visible) dessinerSilhouette(silhouette, 2.5 / zoomAffiche); // même épaisseur à tous les zooms

    const centre = noeuds.get(ouvert) || survole;
    const retenus = choisirRetenus(coches);
    if (groupe) [...groupe.membres, ...groupe.lies].forEach((cle) => retenus.add(cle));
    const famille = familleDe(centre);
    const proches = centre ? voisinage(centre, famille) : null;
    afficherNoeuds(coches, retenus, proches);
    ajusterNoms(coches, proches || new Set());
    if (!groupe) viderFrise();
    if (!detail && !groupe) {
      if (famille && famille.frise) disposerFrise(famille);
      else if (famille) disposerNuage(famille);
      placerCliques();
    }
    ecarterVoisins(centre, famille);
    afficherTraits(coches, retenus, centre);
  }

  // ---------- Mise en valeur au survol, ou à l'ouverture d'un élément ----------
  /**
   * Thème dont les petits thèmes se déploient quand on regarde `centre`, ou null.
   * Un petit thème montré seul (déjà cliqué, ou relié au thème survolé) se regarde sur place :
   * déployer sa famille le ferait bouger sous la souris.
   */
  function familleDe(centre) {
    if (!centre || centre.type !== 'theme') return null;
    if (!detail && centre.dans && !centre.nuage) return null;
    return noeuds.get(centre.dans || centre.cle);
  }

  /** Éléments à garder nets autour d'un élément : ses relations, ses œuvres, sa famille de petits thèmes. */
  function voisinage(centre, famille) {
    const cles = new Set([centre.cle]);
    if (centre.dans) cles.add(centre.dans);
    for (const n of noeuds.values()) {
      if (famille && (n === famille || n.dans === famille.cle)) cles.add(n.cle);
      if ((n.themes || []).includes(centre.cle)) cles.add(n.cle);
    }
    for (const t of traits) {
      if (t.a === centre) cles.add(t.b.cle);
      if (t.b === centre) cles.add(t.a.cle);
    }
    return cles;
  }

  // Thèmes déjà cliqués, retenus tant que l'onglet est ouvert, même si la page est rechargée :
  // les discrets restent en grand, les petits thèmes cachés restent visibles.
  const cliques = new Set(JSON.parse(sessionStorage.getItem('cliques') || '[]'));
  function retenirClic(n) {
    if (!n.discret && n.niveau !== 3) return;
    cliques.add(n.cle);
    sessionStorage.setItem('cliques', JSON.stringify([...cliques]));
    filtrer();
  }

  /**
   * Tailles d'un thème discret : petite au repos, la plus grande s'il est regardé ou relié à l'élément regardé (`proche`),
   * normale s'il est coché ou déjà cliqué (`garde`) : à cette taille, les noms voisins ne se recouvrent pas.
   */
  function reglerDiscret(n, proche, garde) {
    const enGrand = proche || garde;
    const { normale } = n;
    const pourHauteur = (pixels) => pixels / (n.police * zoomAffiche);
    n.repos = Math.min(normale, Math.max(normale * DISCRET.part, pourHauteur(DISCRET.repos)));
    n.grand = proche && !groupe ? Math.max(normale, Math.min(normale * 1.6, pourHauteur(DISCRET.survol))) : normale;
    n.but = enGrand ? 1 : 0;
    n.echelle = enGrand ? n.grand : n.repos;
    if (enGrand && !detail) coucheNoeuds.addChild(n.vue); // au premier plan
    agrandir(n, 0);
  }

  /** Avance d'un pas entre la petite et la grande taille. La zone à toucher garde au moins la taille normale. */
  function agrandir(n, pas = 0.2) {
    const ecart = n.but - (n.etape || 0);
    n.etape = immobile.matches || Math.abs(ecart) < 0.02 ? n.but : (n.etape || 0) + ecart * pas;
    const echelle = n.repos + (n.grand - n.repos) * n.etape;
    if (echelle === n.vue.scale.x) return;
    n.vue.scale.set(echelle);
    const { l, h } = n.vue.taille;
    const zone = Math.max(1, n.normale / echelle);
    n.vue.hitArea = new PIXI.Rectangle((l * (1 - zone)) / 2, (h * (1 - zone)) / 2, l * zone, h * zone);
  }

  // Vrai pour le thème dont la frise est ouverte, et pour chacune de ses époques.
  const dansFrise = (n) => Boolean(groupe && groupe.frise) && (n.cle === groupe.theme.cle || groupe.frise.cles.includes(n.cle));

  // Endroit où un nom est montré : sa place, ou celle où un voisin l'a poussé.
  const lieu = (n) => (n.pousse ? n.vers || n.vue.position : n);

  /**
   * En vue d'ensemble, les noms nets qui se chevauchent s'écartent ; ils reprennent leur place dès qu'ils le peuvent.
   * Le thème regardé et sa famille ne bougent pas : ils fuiraient sous la souris.
   */
  function ecarterVoisins(centre, famille) {
    const nets = detail || groupe ? [] : [...noeuds.values()].filter((n) => n.type === 'theme' && n.vue.visible && n.alpha > 0.5);
    const boites = new Map(nets.map((n) => {
      const fixe = n.fixe || n.nuage || n.range || n === centre || n === famille;
      const { x, y } = n.nuage || n.range ? n.vue.position : (fixe && lieu(n)) || n;
      return [n, { x, y, l: n.vue.taille.l * n.echelle, h: n.vue.taille.h * n.echelle, fixe }];
    }));
    ecarterNoms([...boites.values()]);
    for (const n of noeuds.values()) {
      if (n.type !== 'theme' || n.nuage || n.range || n.decale) { n.pousse = false; continue; }
      // Un nom pâli ne gêne personne : s'il a été poussé, il attend là où il est.
      if (n.pousse && nets.length && !boites.has(n)) continue;
      const { x, y } = boites.get(n) || n;
      const pousse = x !== n.x || y !== n.y;
      if (pousse || n.pousse) n.vers = { x, y };
      n.pousse = pousse;
    }
  }

  /** Remet chaque thème à sa place et adapte la taille des noms au zoom. `proches` : les éléments à montrer en grand. */
  function ajusterNoms(coches, proches) {
    for (const n of noeuds.values()) {
      if (n.nuage || n.range) n.vue.position.set(n.x, n.y);
      n.nuage = false;
      n.range = false;
      if (n.type !== 'theme') continue;
      const tailleEcran = n.police * zoomAffiche;
      const minimum = n.niveau === 3 && !groupe ? 15 / tailleEcran : 0;
      n.normale = Math.max(minimum, Math.min(1, NOM_MAX / tailleEcran));
      if (dansFrise(n)) n.normale *= groupe.frise.echelleDe(n);
      else if (groupe && groupe.echelles.has(n.cle)) n.normale = groupe.echelles.get(n.cle);
      n.echelle = n.normale;
      if (n.discret) reglerDiscret(n, proches.has(n.cle), coches.has(n.cle) || cliques.has(n.cle));
      else n.vue.scale.set(n.echelle);
    }
  }

  /** Répartit des thèmes en lignes d'une largeur limitée. */
  function rangerEnLignes(themes, largeurMax) {
    const lignes = [];
    for (const n of themes) {
      const l = n.vue.taille.l * n.echelle;
      let ligne = lignes[lignes.length - 1];
      if (!ligne || ligne.l + l > largeurMax) lignes.push(ligne = { l: 0, h: 0, noms: [] });
      ligne.noms.push([n, ligne.l + l / 2]);
      ligne.l += l;
      ligne.h = Math.max(ligne.h, n.vue.taille.h * n.echelle);
    }
    return lignes;
  }

  /**
   * Distance dont il faut éloigner un bloc { x, l, h }, posé sous `parent` (sens 1) ou au-dessus (sens -1),
   * pour ne recouvrir aucun des noms reliés à ce parent.
   */
  function reculerNuage(parent, bloc, sens) {
    const liens = voisinage(parent, null);
    const ici = lieu(parent);
    const voisins = [...noeuds.values()].filter((n) => n.type === 'theme' && n !== parent
      && n.dans !== parent.cle && n.vue.visible && liens.has(n.cle));
    const gene = (y) => voisins.find((n) => Math.abs(n.x - bloc.x) < (bloc.l + n.vue.taille.l * n.echelle) / 2
      && Math.abs(n.y - y) < (bloc.h + n.vue.taille.h * n.echelle) / 2 - 1);
    const depart = ici.y + sens * ((parent.vue.taille.h * parent.echelle + bloc.h) / 2);
    let y = depart;
    // Chaque nom gênant est dépassé une fois au plus : la boucle s'arrête toujours.
    for (let n = gene(y); n; n = gene(y)) y = n.y + sens * ((bloc.h + n.vue.taille.h * n.echelle) / 2);
    return Math.abs(y - depart);
  }

  /** Haut d'un bloc { x, l, h } posé près de `parent` : dessous de préférence, sinon au-dessus. */
  function hautDuBloc(parent, bloc) {
    const demi = (parent.vue.taille.h / 2) * parent.echelle;
    const { y } = lieu(parent);
    const [dessous, dessus] = [reculerNuage(parent, bloc, 1), reculerNuage(parent, bloc, -1)];
    const placeDessous = monde.y + (y + demi + dessous + bloc.h) * zoomAffiche < app.screen.height - 70;
    const placeDessus = monde.y + (y - demi - dessus - bloc.h) * zoomAffiche > 0;
    const enBas = placeDessous && !(placeDessus && dessus + demi < dessous);
    return enBas ? y + demi + dessous : y - demi - dessus - bloc.h;
  }

  // Pose un petit thème près de son parent regardé, au premier plan.
  function poserPetit(n, x, y) {
    n.nuage = true;
    n.vers = null;
    n.vue.position.set(x, y);
    coucheNoeuds.addChild(n.vue);
  }

  // Efface la ligne du temps, au survol comme à l'ouverture, et remet sa couche derrière les éléments.
  function viderFrise() {
    if (coucheFrise.parent !== monde) monde.addChildAt(coucheFrise, monde.getChildIndex(coucheNoeuds));
    coucheFrise.removeChildren().forEach((v) => v.destroy({ children: true }));
  }

  /** En vue d'ensemble, la frise du thème survolé, en petit, près de lui et sans sortir de l'écran. */
  function disposerFrise(parent) {
    const places = new Map();
    const frise = poserFrise(parent, noeuds, places);
    const largeur = Math.min(FRISE_SURVOL, app.screen.width - 40) / zoomAffiche;
    const k = largeur / frise.largeur; // réduction par rapport à la grande frise
    const bord = 20 / zoomAffiche + largeur / 2;
    const [gauche, droite] = [-monde.x / zoomAffiche + bord, (app.screen.width - monde.x) / zoomAffiche - bord];
    const x = Math.min(Math.max(lieu(parent).x, gauche), droite);
    const y = hautDuBloc(parent, { x, l: largeur, h: (frise.bas - frise.sommet) * k });
    // Même calcul pour le dessin et pour les noms : la grande frise, réduite puis déplacée.
    const [decalX, decalY] = [x - parent.x * k, y - frise.sommet * k];
    const dessin = dessinerFrise(frise);
    dessin.scale.set(k);
    dessin.position.set(decalX, decalY);
    // Un fond clair, devant les noms pâlis, garde les époques lisibles.
    const fond = new PIXI.Graphics().roundRect(x - largeur / 2, y, largeur, (frise.bas - frise.sommet) * k, 12 / zoomAffiche);
    coucheFrise.addChild(fond.fill({ color: '#ecedf1', alpha: 0.88 }), dessin);
    coucheNoeuds.addChild(coucheFrise);
    for (const [cle, place] of places) {
      const n = noeuds.get(cle);
      n.echelle = frise.echelleDe(n) * k;
      n.vue.scale.set(n.echelle);
      poserPetit(n, decalX + place.x * k, decalY + place.y * k);
    }
  }

  /** En vue d'ensemble, les petits thèmes du parent regardé se rangent en lignes sous lui (ou au-dessus). */
  function disposerNuage(parent) {
    const petits = [...noeuds.values()].filter((n) => n.dans === parent.cle && n.vue.visible);
    const lignes = rangerEnLignes(petits, 420 / zoomAffiche);
    const { x: centre } = lieu(parent);
    const bloc = { x: centre, l: Math.max(0, ...lignes.map((l) => l.l)), h: lignes.reduce((s, l) => s + l.h, 0) };
    let y = hautDuBloc(parent, bloc);
    for (const ligne of lignes) {
      for (const [n, x] of ligne.noms) poserPetit(n, centre - ligne.l / 2 + x, y + ligne.h / 2);
      y += ligne.h;
    }
  }

  /**
   * En vue d'ensemble, les petits thèmes déjà cliqués se posent près de leur place, sans recouvrir un autre nom.
   * On compte les thèmes discrets à leur taille normale : ainsi rien ne bouge quand ils grandissent.
   */
  function placerCliques() {
    const boite = (n) => ({ x: n.x, y: n.y, l: n.vue.taille.l * n.normale, h: n.vue.taille.h * n.normale });
    const occupes = [...noeuds.values()].filter((n) => n.type === 'theme' && n.niveau < 3).map(boite);
    for (const cle of cliques) {
      const n = noeuds.get(cle);
      if (!n || n.niveau !== 3 || n.nuage) continue;
      const b = boite(n);
      const libre = () => occupes.every((o) => Math.abs(o.x - b.x) >= (o.l + b.l) / 2 || Math.abs(o.y - b.y) >= (o.h + b.h) / 2);
      // Essaie des points de plus en plus éloignés, en spirale.
      for (let i = 1; i < 600 && !libre(); i++) {
        const rayon = (6 * Math.sqrt(i)) / zoomAffiche;
        b.x = n.x + Math.cos(i * 2.4) * rayon * 1.25;
        b.y = n.y + Math.sin(i * 2.4) * rayon;
      }
      n.range = true;
      n.vers = null;
      n.vue.position.set(b.x, b.y);
      coucheNoeuds.addChild(n.vue);
      occupes.push(b);
    }
  }

  // Retient l'élément sous la souris, et redessine la carte autour de lui.
  let sortie;
  function survoler(n) {
    if (geste) return;
    clearTimeout(sortie);
    const changer = () => { if (survole !== n) { survole = n; filtrer(); } };
    // Un délai à la sortie laisse le temps d'atteindre un petit thème qui vient d'apparaître.
    if (n) changer(); else sortie = setTimeout(changer, 700);
  }

  // Nombre d'œuvres par ligne autour d'un thème : un téléphone est étroit.
  const parLigne = () => (window.innerWidth <= 640 ? 2 : 4);

  // Thèmes liés à un thème : reliés par un trait, son grand thème et ses petits thèmes.
  function themesLies(n) {
    const cles = voisinage(n, n);
    return [...noeuds.values()].filter((v) => v.type === 'theme' && v !== n && cles.has(v.cle));
  }
  const regrouperAutour = (n) => (n.type === 'theme' ? regrouper(n, noeuds, parLigne(), themesLies(n)) : null);

  /** Range les œuvres et les thèmes liés autour du thème ouvert, et écarte le reste ; tout reprend sa place quand on ferme. */
  function regrouperOuvert() {
    const n = noeuds.get(ouvert);
    if (n && groupe && groupe.membres.has(n.cle)) return; // on lit un élément du groupe : rien ne bouge
    groupe = n ? regrouperAutour(n) : null;
    const { places, membres, lies, frise } = groupe || { places: new Map(), membres: [], lies: [] };
    for (const e of noeuds.values()) {
      const place = places.get(e.cle);
      if (place || e.decale) e.vers = place || { x: e.x, y: e.y };
      e.decale = Boolean(place);
    }
    viderFrise();
    if (frise) coucheFrise.addChild(dessinerFrise(frise));
    for (const cle of [...lies, ...membres]) coucheNoeuds.addChild(noeuds.get(cle).vue); // au premier plan
  }

  // Rapproche un élément de la place où il doit aller, un peu à chaque image.
  function glisser(n) {
    const [dx, dy] = [n.vers.x - n.vue.x, n.vers.y - n.vue.y];
    const arrive = immobile.matches || Math.hypot(dx, dy) * zoomAffiche < 0.5;
    n.vue.position.set(arrive ? n.vers.x : n.vue.x + dx * 0.2, arrive ? n.vers.y : n.vue.y + dy * 0.2);
    if (arrive) n.vers = null;
  }

  // Garde un élément en valeur tant que sa fiche est ouverte (null : plus aucun).
  function epingler(cle) {
    ouvert = cle;
    regrouperOuvert();
    filtrer();
  }

  // Boutons des filtres : cocher un thème, ou « Tout afficher ».
  $('filtres').addEventListener('change', filtrer);
  $('filtres').addEventListener('submit', (e) => e.preventDefault());
  $('tout').addEventListener('click', () => { cases.forEach((c) => { c.checked = false; }); filtrer(); });

  // ---------- Caméra ----------
  // Zoome en gardant fixe le point (x, y) de l'écran : celui sous la souris, entre les doigts, ou le centre.
  function zoomer(facteur, x = app.screen.width / 2, y = app.screen.height / 2) {
    const avant = monde.scale.x;
    const apres = Math.min(2.5, Math.max(0.06, avant * facteur));
    monde.position.set(x - (x - monde.x) * (apres / avant), y - (y - monde.y) * (apres / avant));
    monde.scale.set(apres);
  }

  // Bouton « Tout voir » : calcule le cadre qui contient tout, puis le zoom qui le fait tenir à l'écran.
  function ajuster() {
    // Le cadrage se fait sur la vue d'ensemble : thèmes visibles sans zoom, ou éléments filtrés.
    monde.scale.set(SEUIL_DETAIL / 2);
    survole = null;
    filtrer();
    const v = [...noeuds.values()].filter((n) => n.vue.visible);
    if (!v.length) return;
    const cadres = v.map(({ vue, vers }) => ({ ...(vers || { x: vue.x, y: vue.y }), l: vue.taille.l / 2, h: vue.taille.h / 2 }));
    if (silhouette.visible) cadres.push({ x: 0, y: 0, ...SILHOUETTE });
    const g = Math.min(...cadres.map((c) => c.x - c.l));
    const d = Math.max(...cadres.map((c) => c.x + c.l));
    const h = Math.min(...cadres.map((c) => c.y - c.h));
    const b = Math.max(...cadres.map((c) => c.y + c.h));
    const { width: L, height: H } = app.screen;
    const [haut, bas] = [90, 80];
    const echelle = Math.min(1.1, (L - 40) / (d - g), (H - haut - bas) / (b - h));
    monde.scale.set(echelle);
    monde.position.set(L / 2 - ((g + d) / 2) * echelle, haut + (H - haut - bas) / 2 - ((h + b) / 2) * echelle);
  }

  // Zoom qui fait tenir un cadre dans la partie de l'écran que la fiche ne cache pas, sans devenir illisible.
  function zoomPour(cadre, mobile) {
    const largeur = app.screen.width - (mobile ? 0 : 380);
    const hauteur = app.screen.height * (mobile ? 0.45 : 1) - 150;
    return Math.min(0.85, Math.max(cadre.l > 1500 ? 0.4 : 0.5, Math.min(largeur / cadre.l, hauteur / cadre.h)));
  }

  // Amène un élément dans la partie de l'écran que la fiche ne cache pas. Un thème vient avec ses œuvres.
  function centrer(n) {
    const mobile = window.innerWidth <= 640;
    const duGroupe = groupe && groupe.membres.has(n.cle);
    const { cadre, frise } = regrouperAutour(n) || {};
    const but = cadre || (duGroupe ? groupe.places.get(n.cle) : n);
    const actuel = monde.scale.x;
    const zoom = cadre ? zoomPour(cadre, mobile) : 0.5;
    if (actuel < 0.5 || (cadre && actuel > zoom)) monde.scale.set(zoom);
    const x = mobile ? app.screen.width / 2 : (app.screen.width - 380) / 2;
    const y = app.screen.height * (mobile ? 0.24 : 0.5);
    // Sur téléphone, la place manque : on montre la ligne du temps plutôt que le milieu de l'ensemble.
    const hauteur = mobile && frise ? frise.y : but.y;
    monde.position.set(x - but.x * monde.scale.x, y - hauteur * monde.scale.x);
  }

  // Molette de la souris, puis boutons +, − et « Tout voir ».
  scene.addEventListener('wheel', (e) => {
    e.preventDefault();
    const r = scene.getBoundingClientRect();
    zoomer(Math.exp(-e.deltaY * (e.deltaMode ? 0.04 : 0.0014)), e.clientX - r.left, e.clientY - r.top);
  }, { passive: false });
  $('plus').addEventListener('click', () => zoomer(1.3));
  $('moins').addEventListener('click', () => zoomer(1 / 1.3));
  $('ajuster').addEventListener('click', ajuster);

  // ---------- Pointeurs : cliquer, déplacer un élément, déplacer la carte, pincer ----------
  // `doigts` : les doigts (ou la souris) posés sur la carte. `geste` : le déplacement en cours.
  const doigts = new Map();
  let geste = null; // { n, depart, origine, bouge }

  // Appui sur un élément : l'arrêter ici évite de déplacer aussi la carte.
  function saisir(e, n) {
    e.stopPropagation();
    commencer(e, n);
  }

  // Début d'un geste. Un second doigt annule le déplacement : on passe au zoom.
  function commencer(e, n) {
    doigts.set(e.pointerId, { x: e.global.x, y: e.global.y });
    if (doigts.size > 1) {
      if (geste && geste.deplace) deposer(geste);
      geste = null;
      return;
    }
    const deplace = Boolean(n && n.deplacable && !trace && !n.nuage && !n.decale);
    if (deplace) n.vers = null; // il suit la souris, plus un voisin
    const cible = deplace ? n.vue : monde;
    geste = { n, deplace, cible, depart: { x: e.global.x, y: e.global.y }, origine: { x: cible.x, y: cible.y }, bouge: false };
  }
  app.stage.on('pointerdown', (e) => commencer(e, null));

  // Mouvement : avec deux doigts, on zoome ; avec un seul, on déplace l'élément ou la carte.
  // En dessous de 5 pixels, c'est un clic un peu tremblé, pas un déplacement.
  app.stage.on('globalpointermove', (e) => {
    const doigt = doigts.get(e.pointerId);
    if (!doigt) return;
    if (doigts.size === 2) {
      const autre = [...doigts].find(([id]) => id !== e.pointerId)[1];
      const avant = Math.hypot(doigt.x - autre.x, doigt.y - autre.y);
      const apres = Math.hypot(e.global.x - autre.x, e.global.y - autre.y);
      if (avant > 0) zoomer(apres / avant, (e.global.x + autre.x) / 2, (e.global.y + autre.y) / 2);
    }
    doigts.set(e.pointerId, { x: e.global.x, y: e.global.y });
    if (!geste) return;
    const dx = e.global.x - geste.depart.x;
    const dy = e.global.y - geste.depart.y;
    if (!geste.bouge && Math.hypot(dx, dy) < 5) return;
    geste.bouge = true;
    const k = geste.deplace ? monde.scale.x : 1;
    geste.cible.position.set(geste.origine.x + dx / k, geste.origine.y + dy / k);
  });

  // Fin du déplacement d'un élément : enregistre sa place, ou le remet où il était si le serveur refuse.
  async function deposer({ n, bouge }) {
    if (!bouge) return;
    const ancienne = { x: n.x, y: n.y };
    n.x = Math.round(n.vue.x);
    n.y = Math.round(n.vue.y);
    n.pousse = false;
    regrouperOuvert();
    filtrer(); // ses petits thèmes le suivent
    try {
      await api('/api/positions', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cle: n.cle, x: n.x, y: n.y }),
      });
      if (personnel && n.type === 'theme' && $('retablir').hidden) {
        $('retablir').hidden = false;
        annoncer('Thème déplacé pour vous seulement : les autres ne voient pas ce changement.');
      }
    } catch (err) {
      Object.assign(n, ancienne, { pousse: false, vers: null });
      n.vue.position.set(n.x, n.y);
      annoncer(err.message);
    }
  }

  // Le doigt se lève : fin d'un déplacement, ou clic qui ouvre une fiche ou choisit un élément à relier.
  function relacher(e) {
    doigts.delete(e.pointerId);
    const g = geste;
    geste = null;
    if (!g) return;
    if (g.bouge) {
      if (g.deplace) deposer(g);
    } else if (g.n && e.type !== 'pointercancel') {
      if (trace) choisir(g.n);
      else {
        retenirClic(g.n);
        const dejaRange = groupe && groupe.membres.has(g.n.cle);
        if (!dejaRange && (!detail || g.n.type === 'theme')) centrer(g.n);
        ouvrir(g.n.cle);
      }
    }
  }
  window.addEventListener('pointerup', relacher);
  window.addEventListener('pointercancel', relacher);

  // ---------- Messages et panneau ----------
  // Affiche un message en haut de la carte, effacé après 6 secondes (duree = 0 : il reste).
  let minuterie;
  function annoncer(message, duree = 6000) {
    clearTimeout(minuterie);
    $('message').textContent = message;
    $('message').hidden = !message;
    if (message && duree) minuterie = setTimeout(() => { $('message').hidden = true; }, duree);
  }

  // Ouvre la fiche à côté de la carte.
  function montrerPanneau() {
    // La fiche d'un thème peut avoir son ambiance : fond et police.
    const fiche = $('panneau-contenu').querySelector('[data-nom-ambiance]');
    const ambiance = fiche && fiche.dataset.nomAmbiance;
    if (ambiance) $('panneau').dataset.ambiance = ambiance; else delete $('panneau').dataset.ambiance;
    $('panneau').hidden = false;
    $('panneau').scrollTop = 0;
    $('fermer').focus({ preventScroll: true });
  }

  // Flèches du carrousel d'images d'un thème : font défiler la bande d'une largeur.
  $('panneau-contenu').addEventListener('click', (e) => {
    const fleche = e.target.closest('[data-defiler]');
    if (!fleche) return;
    const bande = fleche.parentElement.querySelector('[data-bande]');
    bande.scrollBy({ left: fleche.dataset.defiler * bande.clientWidth * 0.9, behavior: immobile.matches ? 'auto' : 'smooth' });
  });

  // Demande au serveur la fiche d'un élément et l'affiche.
  async function ouvrir(cle) {
    const [type, id] = cle.split('-');
    try {
      const r = await fetch(`/${type}s/${id}/panneau`);
      if (!r.ok) throw new Error('Cet élément n’est plus disponible. Rechargez la page.');
      $('panneau-contenu').innerHTML = await r.text(); // HTML rendu et échappé par le serveur
      montrerPanneau();
      epingler(cle);
    } catch (err) {
      annoncer(err.message);
    }
  }

  // Nom d'un élément, ou début de son texte pour un commentaire.
  const nommer = (n) => n.titre || (n.texte.length > 40 ? `${n.texte.slice(0, 39)}…` : n.texte);

  // Construit la fiche d'un trait. Les textes sont placés avec textContent : ils ne peuvent pas devenir du code.
  function ouvrirTrait({ a, b, donnees: l }) {
    const ajout = (balise, texte, props = {}) => Object.assign(document.createElement(balise), { textContent: texte, ...props });
    const origine = l.prive ? 'Trait visible par vous seulement' : `Trait tracé par ${l.auteur}`;
    const contenu = [ajout('h2', `${nommer(a)} et ${nommer(b)}`), ajout('p', origine, { className: 'discret' })];
    if (l.image) {
      const alt = l.texte || 'Image du trait';
      contenu.push(ajout('img', '', { src: `/uploads/${l.image}`, alt, className: 'apercu' }));
    }
    if (l.texte) contenu.push(ajout('p', l.texte, { className: 'texte' }));
    if (l.url) contenu.push(ajout('a', l.url, { href: l.url, target: '_blank', rel: 'noopener nofollow', className: 'texte' }));
    if (l.supprimable) {
      const p = ajout('p', '');
      const bouton = ajout('button', 'Supprimer le trait', { className: 'lien danger', type: 'button' });
      bouton.addEventListener('click', async () => {
        if (!window.confirm('Supprimer ce trait ?')) return;
        try {
          await api(`/api/traits/${l.id}`, { method: 'DELETE' });
          fermerPanneau();
          await charger();
        } catch (err) { annoncer(err.message); }
      });
      p.append(bouton);
      contenu.push(p);
    }
    $('panneau-contenu').replaceChildren(...contenu);
    montrerPanneau();
  }

  // Ferme la fiche.
  function fermerPanneau() {
    $('panneau').hidden = true;
    epingler(null);
  }
  $('fermer').addEventListener('click', fermerPanneau);

  // ---------- Tracer un trait ----------
  let trace = null; // { premier, second }

  // Entre dans le mode « Tracer un trait », ou en sort.
  function modeTrace(actif) {
    trace = actif ? {} : null;
    filtrer();
    $('tracer').setAttribute('aria-pressed', String(actif));
    if (actif) fermerPanneau();
    annoncer(actif ? 'Choisissez le premier élément à relier.' : '', 0);
  }

  // Premier clic : le départ du trait. Second clic : son arrivée, puis la fenêtre pour ajouter un contenu.
  function choisir(n) {
    if (!trace.premier) {
      if (['post', 'comment'].includes(n.type) && !n.deplacable) {
        return annoncer('Choisissez un thème, une œuvre, ou un post ou commentaire à vous.', 0);
      }
      trace.premier = n;
      filtrer();
      return annoncer(`Reliez ${NOMS[n.type]} « ${nommer(n)} » à un second élément.`, 0);
    }
    const p = trace.premier;
    const possible = p !== n && (PAIRES.includes(`${p.type}>${n.type}`) || PAIRES.includes(`${n.type}>${p.type}`));
    if (!possible) {
      return annoncer('On peut relier deux thèmes, un post et un thème, ou un commentaire et un thème ou une œuvre.', 0);
    }
    trace.second = n;
    $('form-trait').reset();
    $('erreur-trait').hidden = true;
    $('resume-trait').textContent = `Entre « ${nommer(p)} » et « ${nommer(n)} ».`;
    $('dialogue-trait').showModal();
  }

  // Boutons réservés aux personnes connectées.
  if (connecte) {
    $('retablir').addEventListener('click', async () => {
      if (!window.confirm('Remettre tous les thèmes à leur place commune ? Vos traits sont conservés.')) return;
      try {
        await api('/api/positions', { method: 'DELETE' });
        await charger();
        ajuster();
      } catch (err) { annoncer(err.message); }
    });
    $('tracer').addEventListener('click', () => modeTrace(!trace));
    $('annuler-trait').addEventListener('click', () => $('dialogue-trait').close());
    $('dialogue-trait').addEventListener('close', () => { modeTrace(false); filtrer(); });
    $('form-trait').addEventListener('submit', async (e) => {
      e.preventDefault();
      const corps = new FormData(e.target);
      // Le fichier doit rester le dernier champ reçu par le serveur.
      const image = corps.get('image');
      corps.delete('image');
      const prive = personnel && trace.premier.type === 'theme' && trace.second.type === 'theme';
      corps.set('source', trace.premier.cle);
      corps.set('cible', trace.second.cle);
      if (image && image.size) corps.set('image', image);
      const bouton = e.submitter;
      if (bouton) bouton.disabled = true;
      try {
        await api('/api/traits', { method: 'POST', body: corps });
        $('dialogue-trait').close();
        await charger();
        annoncer(prive ? 'Trait ajouté, visible par vous seulement.' : 'Trait ajouté.');
      } catch (err) {
        $('erreur-trait').textContent = err.message;
        $('erreur-trait').hidden = false;
      } finally {
        if (bouton) bouton.disabled = false;
      }
    });
  }

  // La touche Échap annule le trait en cours, ou ferme la fiche.
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (trace && !trace.second) { modeTrace(false); filtrer(); } else fermerPanneau();
  });

  // ---------- Premier affichage ----------
  try {
    await charger();
    ajuster();
    // Une adresse comme /?ouvrir=post-3 ouvre directement cet élément.
    const parametres = new URLSearchParams(window.location.search);
    const cle = parametres.get('ouvrir');
    if (cle) {
      window.history.replaceState(null, '', '/');
      const n = noeuds.get(cle);
      if (n) {
        if (!n.vue.visible) $('tout').click();
        centrer(n);
        ouvrir(cle);
      }
    }
  } catch (err) {
    annoncer(err.message, 0);
  }
})();
