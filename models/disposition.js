// Range toute la carte pour que rien ne se chevauche. Ne sert que sur demande (npm run hierarchie, import de Notion).
// Idée : les thèmes liés s'attirent, ceux qui se touchent se repoussent, puis tout se resserre vers le centre.
//
// Ce fichier utilise :
// - db : la base ; placeLibre et deplacer (position) : trouvent et enregistrent une place ;
// - decrire et reglages (Hierarchie) : les thèmes, leurs relations et la zone de chaque catégorie.
// Pour un élément, x et y sont son centre, l et h son encombrement, w et ht la place réservée à tout son groupe.

const { db } = require('../config/database');
const { placeLibre, deplacer } = require('./position');
const { decrire, reglages } = require('./Hierarchie');

const CARTE = { l: 240, h: 130 }; // encombrement d'une œuvre, marge comprise
// Place prise par le dessin du corps (public/js/silhouette.js) : tête, bras, tronc et jambes.
const CORPS = [
  { x: 0, y: -2680, w: 1200, ht: 1400 }, { x: 0, y: -1640, w: 6500, ht: 800 }, { x: 0, y: 1050, w: 1950, ht: 4600 },
].map((o) => ({ ...o, l: o.w, h: o.ht }));
// Réglages du calcul. L'angle d'or répartit des points en spirale, comme les graines d'un tournesol.
const ANGLE_OR = 2.399963;
const ETIREMENT = 2.3; // au-dessus de 1, on écarte plutôt en largeur : l'écran est large
const ECART_MIN = 260; // deux noms côte à côte ne doivent pas se lire comme un seul
const TOURS_FORCES = 700; // tours pendant lesquels les thèmes s'attirent, de moins en moins
const TOURS_ECARTS = 500; // tours suivants, où l'on supprime seulement les recouvrements
const PAS_RESSERRAGE = 25;
// À chaque tour, part du chemin faite vers les thèmes liés, et vers la zone de la catégorie.
// Les liens tirent plus fort : les thèmes liés sont voisins et leurs traits se croisent peu.
const ATTRAIT_LIENS = 0.08;
const ATTRAIT_ZONE = 0.02;

// Additionne une valeur prise dans chaque élément d'une liste.
const somme = (liste, valeur) => liste.reduce((s, e) => s + valeur(e), 0);

// Toutes les œuvres, chacune avec ses thèmes.
function lireOeuvres(parId) {
  const oeuvres = new Map(db.prepare('SELECT id FROM oeuvres ORDER BY id').all().map((o) => [o.id, { id: o.id, themes: [] }]));
  for (const l of db.prepare('SELECT * FROM oeuvre_themes').all()) oeuvres.get(l.oeuvre_id).themes.push(parId.get(l.theme_id));
  return [...oeuvres.values()];
}

/** Donne à chaque groupe un rectangle (w, ht) assez grand pour son nom, ses petits thèmes et leurs œuvres. */
function mesurer(groupes, themes, oeuvres, racine) {
  const aires = new Map(themes.map((t) => [t, 0]));
  const ajouter = (t, aire) => aires.set(t, aires.get(t) + aire);
  for (const g of groupes) ajouter(g, g.l * g.h * 1.3);
  for (const t of themes.filter((x) => x.parent)) ajouter(racine(t), t.l * t.h * 1.3);
  for (const o of oeuvres) for (const t of o.themes) ajouter(racine(t), (CARTE.l * CARTE.h * 1.25) / o.themes.length);
  for (const g of groupes) {
    // Marge m telle que (l + m) × (h + m) = aire.
    const [s, p] = [g.l + g.h, g.l * g.h - aires.get(g) * 1.05];
    const marge = Math.max(40, (-s + Math.sqrt(Math.max(0, s * s - 4 * p))) / 2);
    g.w = g.l + Math.max(ECART_MIN, marge);
    g.ht = g.h + marge;
  }
}

/** Place de départ : les émotions en cercle autour du centre, les autres dans la zone de leur catégorie. */
function placerAuDepart(groupes, obstacles) {
  const total = somme([...groupes, ...obstacles], (g) => g.w * g.ht) * 0.9;
  const largeur = Math.sqrt(total * 2.1);
  const hauteur = total / largeur;
  const emotions = groupes.filter((g) => g.emotion);
  const zone = (g) => {
    const rang = emotions.indexOf(g);
    if (rang < 0) return (reglages.categories[g.categorie] || {}).place || [0, 0];
    const angle = (rang / emotions.length) * 2 * Math.PI;
    return [Math.cos(angle) * 0.27, Math.sin(angle) * 0.24];
  };
  groupes.forEach((g, i) => {
    const [x, y] = zone(g);
    g.but = { x: x * largeur, y: y * hauteur };
    g.x = g.but.x + Math.cos(i * ANGLE_OR) * 40 * Math.sqrt(i);
    g.y = g.but.y + Math.sin(i * ANGLE_OR) * 40 * Math.sqrt(i);
  });
}

/** Déplacement de `b` qui le sépare de `a` par le chemin le plus court, ou null s'ils ne se touchent pas. */
function separation(a, b) {
  const dx = b.x - a.x || 0.1;
  const dy = b.y - a.y || 0.1;
  const tropX = (a.w + b.w) / 2 - Math.abs(dx);
  const tropY = (a.ht + b.ht) / 2 - Math.abs(dy);
  if (tropX <= 0 || tropY <= 0) return null;
  return tropX < tropY * ETIREMENT ? { x: Math.sign(dx) * tropX, y: 0 } : { x: 0, y: Math.sign(dy) * tropY };
}

// Déplace un groupe dans une direction, en tout ou en partie.
function pousser(g, d, part) {
  g.x += d.x * part;
  g.y += d.y * part;
}

// Sépare les groupes qui se touchent, puis les éloigne du dessin du corps, qui lui ne bouge pas.
function ecarter(groupes, obstacles) {
  groupes.forEach((a, i) => {
    for (const b of groupes.slice(i + 1)) {
      const d = separation(a, b);
      if (d) { pousser(a, d, -0.5); pousser(b, d, 0.5); }
    }
  });
  for (const g of groupes) {
    for (const o of obstacles) {
      const d = separation(o, g);
      if (d) pousser(g, d, 1);
    }
  }
}

/** Chaque groupe est attiré par sa zone et par ceux auxquels il est relié, sans recouvrir les autres. */
function equilibrer(groupes, paires, obstacles) {
  for (let tour = 0; tour < TOURS_FORCES + TOURS_ECARTS; tour++) {
    const force = Math.max(0, 1 - tour / TOURS_FORCES);
    for (const g of groupes) pousser(g, { x: g.but.x - g.x, y: g.but.y - g.y }, ATTRAIT_ZONE * force);
    for (const [a, b] of paires) {
      const d = { x: b.x - a.x, y: b.y - a.y };
      if (!a.silhouette) pousser(a, d, ATTRAIT_LIENS * force);
      if (!b.silhouette) pousser(b, d, -ATTRAIT_LIENS * force);
    }
    ecarter(groupes, obstacles);
  }
}

/** Chaque groupe glisse vers le centre tant qu'il ne touche personne. */
function resserrer(groupes, obstacles) {
  const tous = [...groupes, ...obstacles];
  const libre = (g, x, y) => tous.every((o) => o === g
    || Math.abs(o.x - x) >= (o.w + g.w) / 2 || Math.abs(o.y - y) >= (o.ht + g.ht) / 2);
  const distance = (g) => Math.hypot(g.x, g.y * 2);
  const glisser = (g) => {
    const x = g.x - Math.sign(g.x) * PAS_RESSERRAGE;
    const y = g.y - Math.sign(g.y) * PAS_RESSERRAGE;
    let bouge = false;
    if (Math.abs(g.x) > PAS_RESSERRAGE && libre(g, x, g.y)) { g.x = x; bouge = true; }
    if (Math.abs(g.y) > PAS_RESSERRAGE && libre(g, g.x, y)) { g.y = y; bouge = true; }
    return bouge;
  };
  for (let tour = 0, bouge = true; bouge && tour < 400; tour++) {
    bouge = false;
    for (const g of [...groupes].sort((a, b) => distance(a) - distance(b))) bouge = glisser(g) || bouge;
  }
}

/** Renvoie une fonction qui pose un élément à la première place libre, en spirale autour d'un point. */
function creerPoseur(occupes) {
  const poses = occupes.map(({ x, y, l, h }) => ({ x, y, l, h }));
  return (element, centre, { l, h }) => {
    const libre = (x, y) => poses.every((p) => Math.abs(p.x - x) >= (p.l + l) / 2 || Math.abs(p.y - y) >= (p.h + h) / 2);
    for (let i = 0; ; i++) {
      const rayon = 8 * Math.sqrt(i);
      element.x = centre.x + Math.cos(i * ANGLE_OR) * rayon * 1.25;
      element.y = centre.y + Math.sin(i * ANGLE_OR) * rayon;
      if (libre(element.x, element.y)) break;
    }
    poses.push({ x: element.x, y: element.y, l, h });
  };
}

/** Une œuvre se place au centre de ses thèmes. */
function centreDe({ themes }) {
  const n = themes.length || 1;
  return { x: somme(themes, (t) => t.x) / n, y: somme(themes, (t) => t.y) / n };
}

/** Posts et commentaires retrouvent une place libre, près de leurs thèmes ou de ce qu'ils commentent. */
function replacerContributions() {
  const posts = db.prepare(`SELECT p.id, COALESCE(AVG(t.x), 0) x, COALESCE(AVG(t.y), 0) y FROM posts p
    LEFT JOIN post_themes pt ON pt.post_id = p.id LEFT JOIN themes t ON t.id = pt.theme_id GROUP BY p.id ORDER BY p.id`).all();
  for (const { id, ...centre } of posts) {
    const { x, y } = placeLibre('post', centre);
    deplacer('post', id, x, y);
  }
  const commentaires = db.prepare(`SELECT c.id, COALESCE(p.x, o.x, t.x, 0) x, COALESCE(p.y, o.y, t.y, 0) y FROM comments c
    LEFT JOIN posts p ON p.id = c.post_id LEFT JOIN oeuvres o ON o.id = c.oeuvre_id
    LEFT JOIN themes t ON t.id = c.theme_id ORDER BY c.id`).all();
  for (const c of commentaires) {
    const { x, y } = placeLibre('comment', c);
    deplacer('comment', c.id, x, y);
  }
}

/**
 * Redispose toute la carte. Les thèmes visibles se rangent par catégorie et se rapprochent de ceux
 * auxquels ils sont reliés ; les petits thèmes et les œuvres se placent ensuite autour, sans recouvrement.
 */
module.exports = db.transaction(() => {
  const { themes, relations } = decrire();
  const parId = new Map(themes.map((t) => [t.id, t]));
  const oeuvres = lireOeuvres(parId);
  // Un groupe : un thème visible, ses petits thèmes et toutes leurs œuvres.
  const racine = (t) => parId.get(t.parent) || t;

  // Les noms écrits dans le corps ont une place fixe ; les autres groupes s'arrangent autour.
  const fixes = themes.filter((t) => t.silhouette);
  for (const t of fixes) Object.assign(t, { x: t.silhouette.x, y: t.silhouette.y });
  const obstacles = fixes.length ? CORPS : [];
  const groupes = themes.filter((t) => !t.parent && !t.silhouette);
  const paires = relations.map((r) => [racine(parId.get(r.a)), racine(parId.get(r.b))]).filter(([a, b]) => a !== b);

  mesurer(groupes, themes, oeuvres, racine);
  placerAuDepart(groupes, obstacles);
  equilibrer(groupes, paires, obstacles);
  resserrer(groupes, obstacles);

  const poser = creerPoseur([...groupes, ...obstacles]);
  for (const t of themes.filter((x) => x.parent)) poser(t, racine(t), t);
  for (const o of [...oeuvres].sort((a, b) => b.themes.length - a.themes.length)) poser(o, centreDe(o), CARTE);

  for (const t of themes) deplacer('theme', t.id, Math.round(t.x), Math.round(t.y));
  for (const o of oeuvres) deplacer('oeuvre', o.id, Math.round(o.x), Math.round(o.y));
  replacerContributions();
});
