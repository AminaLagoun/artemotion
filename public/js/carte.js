/* global PIXI, dessinerNoeud */
(async () => {
  const $ = (id) => document.getElementById(id);
  const scene = $('scene');
  const connecte = Boolean(scene.dataset.connecte);
  const immobile = window.matchMedia('(prefers-reduced-motion: reduce)');
  const NOMS = { theme: 'le thème', oeuvre: 'l’œuvre', post: 'le post', comment: 'le commentaire' };
  const PAIRES = ['theme>theme', 'post>theme', 'comment>theme', 'comment>oeuvre'];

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
  app.canvas.setAttribute('aria-label', 'Carte des œuvres. La même information est disponible dans les pages Œuvres et Posts.');
  scene.append(app.canvas);

  const monde = new PIXI.Container();
  const fils = new PIXI.Graphics();
  const coucheNoeuds = new PIXI.Container();
  const couchePastilles = new PIXI.Container();
  monde.addChild(fils, coucheNoeuds, couchePastilles);
  app.stage.addChild(monde);
  app.stage.eventMode = 'static';
  app.stage.hitArea = { contains: () => true };

  // ---------- Données ----------
  let noeuds = new Map(); // clé -> données + { vue, visible }
  let traits = [];        // tous les fils à dessiner : { a, b, couleur, largeur, donnees? }

  async function api(url, options) {
    const r = await fetch(url, options);
    if (r.ok) return r.status === 204 || r.status === 201 ? null : r.json();
    const corps = await r.json().catch(() => ({}));
    throw new Error(corps.erreur || 'La connexion au serveur a échoué. Réessayez.');
  }

  async function charger() {
    const donnees = await api('/api/carte');
    coucheNoeuds.removeChildren().forEach((v) => v.destroy({ children: true }));
    couchePastilles.removeChildren().forEach((v) => v.destroy({ children: true }));
    noeuds = new Map(donnees.noeuds.map((n) => [n.cle, n]));

    // Les thèmes restent sous les cartons : leur fond masque les fils, pas les autres éléments.
    for (const n of [...noeuds.values()].sort((a, b) => (b.type === 'theme') - (a.type === 'theme'))) {
      n.vue = dessinerNoeud(n);
      n.vue.position.set(n.x, n.y);
      n.vue.eventMode = 'static';
      n.vue.cursor = 'pointer';
      n.vue.on('pointerdown', (e) => saisir(e, n));
      coucheNoeuds.addChild(n.vue);
    }

    traits = [];
    for (const n of noeuds.values()) {
      for (const t of n.themes || []) traits.push({ a: n, b: noeuds.get(t), couleur: noeuds.get(t).couleur, largeur: 3 });
      if (n.parent) traits.push({ a: n, b: noeuds.get(n.parent), couleur: '#8a8e99', largeur: 2 });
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
    filtrer();
  }

  // ---------- Fils ----------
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
      const { x: ax, y: ay } = t.a.vue;
      const { x: bx, y: by } = t.b.vue;
      const dx = bx - ax;
      const dy = by - ay;
      const d = Math.hypot(dx, dy) || 1;
      const oscille = immobile.matches ? 0 : Math.sin(temps / 1400 + t.graine) * 5;
      const fleche = t.sens * Math.min(d * 0.13, 60) + oscille;
      const cx = (ax + bx) / 2 - (dy / d) * fleche;
      const cy = (ay + by) / 2 + (dx / d) * fleche;
      fils.moveTo(ax, ay).quadraticCurveTo(cx, cy, bx, by).stroke({ width: t.largeur, color: t.couleur });
      if (t.largeur > 2) {
        fils.moveTo(ax, ay).quadraticCurveTo(cx, cy, bx, by).stroke({ width: 0.8, color: '#ffffff', alpha: 0.6 });
      }
      if (t.pastille) t.pastille.position.set((ax + 2 * cx + bx) / 4, (ay + 2 * cy + by) / 4);
    }
  }
  app.ticker.add(() => dessinerFils(performance.now()));

  // ---------- Filtre par thème ----------
  const cases = [...$('filtres').querySelectorAll('input')];
  const memorises = JSON.parse(sessionStorage.getItem('themes') || '[]');
  cases.forEach((c) => { c.checked = memorises.includes(c.value); });

  function filtrer() {
    const coches = new Set(cases.filter((c) => c.checked).map((c) => c.value));
    const tout = coches.size === 0;
    sessionStorage.setItem('themes', JSON.stringify([...coches]));
    $('tout').hidden = tout;

    const visibles = new Set();
    for (const n of noeuds.values()) {
      if (tout || coches.has(n.cle) || (n.themes || []).some((t) => coches.has(t))) visibles.add(n.cle);
    }
    // Un post ou un commentaire suit l'élément visible auquel il est rattaché.
    for (let avant = -1; avant !== visibles.size;) {
      avant = visibles.size;
      for (const t of traits) {
        if (['post', 'comment'].includes(t.a.type) && visibles.has(t.b.cle)) visibles.add(t.a.cle);
      }
    }
    for (const n of noeuds.values()) {
      const visible = visibles.has(n.cle);
      n.vue.visible = visible || n.type === 'theme';
      n.vue.alpha = visible ? 1 : 0.22;
    }
    for (const t of traits) {
      const themes = t.a.type === 'theme' && t.b.type === 'theme';
      t.visible = themes
        ? tout || coches.has(t.a.cle) || coches.has(t.b.cle)
        : visibles.has(t.a.cle) && visibles.has(t.b.cle);
      if (t.pastille) t.pastille.visible = t.visible;
    }
  }
  $('filtres').addEventListener('change', filtrer);
  $('filtres').addEventListener('submit', (e) => e.preventDefault());
  $('tout').addEventListener('click', () => { cases.forEach((c) => { c.checked = false; }); filtrer(); });

  // ---------- Caméra ----------
  function zoomer(facteur, x = app.screen.width / 2, y = app.screen.height / 2) {
    const avant = monde.scale.x;
    const apres = Math.min(2.5, Math.max(0.12, avant * facteur));
    monde.position.set(x - (x - monde.x) * (apres / avant), y - (y - monde.y) * (apres / avant));
    monde.scale.set(apres);
  }

  function ajuster() {
    const v = [...noeuds.values()].filter((n) => n.vue.visible);
    if (!v.length) return;
    const g = Math.min(...v.map((n) => n.vue.x - n.vue.taille.l / 2));
    const d = Math.max(...v.map((n) => n.vue.x + n.vue.taille.l / 2));
    const h = Math.min(...v.map((n) => n.vue.y - n.vue.taille.h / 2));
    const b = Math.max(...v.map((n) => n.vue.y + n.vue.taille.h / 2));
    const { width: L, height: H } = app.screen;
    const [haut, bas] = [70, 80];
    const echelle = Math.min(1.1, (L - 40) / (d - g), (H - haut - bas) / (b - h));
    monde.scale.set(echelle);
    monde.position.set(L / 2 - ((g + d) / 2) * echelle, haut + (H - haut - bas) / 2 - ((h + b) / 2) * echelle);
  }

  function centrer(n) {
    if (monde.scale.x < 0.7) monde.scale.set(0.7);
    const mobile = window.innerWidth <= 640;
    const x = mobile ? app.screen.width / 2 : (app.screen.width - 380) / 2;
    const y = app.screen.height * (mobile ? 0.24 : 0.5);
    monde.position.set(x - n.vue.x * monde.scale.x, y - n.vue.y * monde.scale.x);
  }

  scene.addEventListener('wheel', (e) => {
    e.preventDefault();
    const r = scene.getBoundingClientRect();
    zoomer(Math.exp(-e.deltaY * (e.deltaMode ? 0.04 : 0.0014)), e.clientX - r.left, e.clientY - r.top);
  }, { passive: false });
  $('plus').addEventListener('click', () => zoomer(1.3));
  $('moins').addEventListener('click', () => zoomer(1 / 1.3));
  $('ajuster').addEventListener('click', ajuster);

  // ---------- Pointeurs : cliquer, déplacer un élément, déplacer la carte, pincer ----------
  const doigts = new Map();
  let geste = null; // { n, depart, origine, bouge }

  function saisir(e, n) {
    e.stopPropagation();
    commencer(e, n);
  }

  function commencer(e, n) {
    doigts.set(e.pointerId, { x: e.global.x, y: e.global.y });
    if (doigts.size > 1) {
      if (geste && geste.deplace) deposer(geste);
      geste = null;
      return;
    }
    const deplace = Boolean(n && n.deplacable && !trace);
    const cible = deplace ? n.vue : monde;
    geste = { n, deplace, cible, depart: { x: e.global.x, y: e.global.y }, origine: { x: cible.x, y: cible.y }, bouge: false };
  }
  app.stage.on('pointerdown', (e) => commencer(e, null));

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

  async function deposer({ n, bouge }) {
    if (!bouge) return;
    const ancienne = { x: n.x, y: n.y };
    n.x = Math.round(n.vue.x);
    n.y = Math.round(n.vue.y);
    try {
      await api('/api/positions', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cle: n.cle, x: n.x, y: n.y }),
      });
    } catch (err) {
      Object.assign(n, ancienne);
      n.vue.position.set(n.x, n.y);
      annoncer(err.message);
    }
  }

  function relacher(e) {
    doigts.delete(e.pointerId);
    const g = geste;
    geste = null;
    if (!g) return;
    if (g.bouge) {
      if (g.deplace) deposer(g);
    } else if (g.n && e.type !== 'pointercancel') {
      if (trace) choisir(g.n);
      else ouvrir(g.n.cle);
    }
  }
  window.addEventListener('pointerup', relacher);
  window.addEventListener('pointercancel', relacher);

  // ---------- Messages et panneau ----------
  let minuterie;
  function annoncer(message, duree = 6000) {
    clearTimeout(minuterie);
    $('message').textContent = message;
    $('message').hidden = !message;
    if (message && duree) minuterie = setTimeout(() => { $('message').hidden = true; }, duree);
  }

  function montrerPanneau() {
    $('panneau').hidden = false;
    $('panneau').scrollTop = 0;
    $('fermer').focus({ preventScroll: true });
  }

  async function ouvrir(cle) {
    const [type, id] = cle.split('-');
    try {
      const r = await fetch(`/${type}s/${id}/panneau`);
      if (!r.ok) throw new Error('Cet élément n’est plus disponible. Rechargez la page.');
      $('panneau-contenu').innerHTML = await r.text(); // HTML rendu et échappé par le serveur
      montrerPanneau();
    } catch (err) {
      annoncer(err.message);
    }
  }

  const nommer = (n) => n.titre || (n.texte.length > 40 ? `${n.texte.slice(0, 39)}…` : n.texte);

  function ouvrirTrait({ a, b, donnees: l }) {
    const ajout = (balise, texte, props = {}) => Object.assign(document.createElement(balise), { textContent: texte, ...props });
    const contenu = [ajout('h2', `${nommer(a)} et ${nommer(b)}`), ajout('p', `Trait tracé par ${l.auteur}`, { className: 'discret' })];
    if (l.image) contenu.push(ajout('img', '', { src: `/uploads/${l.image}`, alt: l.texte || 'Image du trait', className: 'apercu' }));
    if (l.texte) contenu.push(ajout('p', l.texte, { className: 'texte' }));
    if (l.url) contenu.push(ajout('a', l.url, { href: l.url, target: '_blank', rel: 'noopener nofollow', className: 'texte' }));
    if (l.supprimable) {
      const p = ajout('p', '');
      const bouton = ajout('button', 'Supprimer le trait', { className: 'lien danger', type: 'button' });
      bouton.addEventListener('click', async () => {
        if (!window.confirm('Supprimer ce trait ?')) return;
        try {
          await api(`/api/traits/${l.id}`, { method: 'DELETE' });
          $('panneau').hidden = true;
          await charger();
        } catch (err) { annoncer(err.message); }
      });
      p.append(bouton);
      contenu.push(p);
    }
    $('panneau-contenu').replaceChildren(...contenu);
    montrerPanneau();
  }

  $('fermer').addEventListener('click', () => { $('panneau').hidden = true; });

  // ---------- Tracer un trait ----------
  let trace = null; // { premier, second }

  function modeTrace(actif) {
    if (trace && trace.premier) trace.premier.vue.alpha = 1;
    trace = actif ? {} : null;
    $('tracer').setAttribute('aria-pressed', String(actif));
    if (actif) $('panneau').hidden = true;
    annoncer(actif ? 'Choisissez le premier élément à relier.' : '', 0);
  }

  function choisir(n) {
    if (!trace.premier) {
      if (['post', 'comment'].includes(n.type) && !n.deplacable) {
        return annoncer('Choisissez un thème, une œuvre, ou un post ou commentaire à vous.', 0);
      }
      trace.premier = n;
      n.vue.alpha = 0.55;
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

  if (connecte) {
    $('tracer').addEventListener('click', () => modeTrace(!trace));
    $('annuler-trait').addEventListener('click', () => $('dialogue-trait').close());
    $('dialogue-trait').addEventListener('close', () => { modeTrace(false); filtrer(); });
    $('form-trait').addEventListener('submit', async (e) => {
      e.preventDefault();
      const corps = new FormData(e.target);
      // Le fichier doit rester le dernier champ reçu par le serveur.
      const image = corps.get('image');
      corps.delete('image');
      corps.set('source', trace.premier.cle);
      corps.set('cible', trace.second.cle);
      if (image && image.size) corps.set('image', image);
      const bouton = e.submitter;
      if (bouton) bouton.disabled = true;
      try {
        await api('/api/traits', { method: 'POST', body: corps });
        $('dialogue-trait').close();
        await charger();
        annoncer('Trait ajouté.');
      } catch (err) {
        $('erreur-trait').textContent = err.message;
        $('erreur-trait').hidden = false;
      } finally {
        if (bouton) bouton.disabled = false;
      }
    });
  }

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (trace && !trace.second) { modeTrace(false); filtrer(); } else $('panneau').hidden = true;
  });

  // ---------- Premier affichage ----------
  try {
    await charger();
    ajuster();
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
