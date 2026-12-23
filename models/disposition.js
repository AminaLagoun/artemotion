const { db } = require('../config/database');
const { placeLibre, deplacer } = require('./position');
const { decrire, reglages } = require('./Hierarchie');

const CARTE = { l: 240, h: 130 }; // encombrement d'une œuvre, marge comprise
// Place prise par le dessin du corps (public/js/silhouette.js) : tête, bras, tronc et jambes.
const CORPS = [
  { x: 0, y: -2680, w: 1200, ht: 1400 }, { x: 0, y: -1640, w: 6500, ht: 800 }, { x: 0, y: 1050, w: 1950, ht: 4600 },
];
const ANGLE_OR = 2.399963;
const ETIREMENT = 2.3; // au-dessus de 1, on écarte plutôt en largeur : l'écran est large

/**
 * Redispose toute la carte. Les thèmes visibles se rangent par catégorie et se rapprochent de ceux
 * auxquels ils sont reliés ; les petits thèmes et les œuvres se placent ensuite autour, sans recouvrement.
 */
module.exports = db.transaction(() => {
  const { themes, relations } = decrire();
  const parId = new Map(themes.map((t) => [t.id, t]));
  const oeuvres = db.prepare('SELECT id FROM oeuvres ORDER BY id').all().map((o) => ({ id: o.id, themes: [] }));
  const oeuvreParId = new Map(oeuvres.map((o) => [o.id, o]));
  for (const l of db.prepare('SELECT * FROM oeuvre_themes').all()) oeuvreParId.get(l.oeuvre_id).themes.push(parId.get(l.theme_id));

  // Un groupe : un thème visible, ses petits thèmes et toutes leurs œuvres.
  const racine = (t) => parId.get(t.parent) || t;
  // Les noms écrits dans le corps ont une place fixe ; les autres groupes s'arrangent autour.
  const fixes = themes.filter((t) => t.silhouette);
  for (const t of fixes) Object.assign(t, { x: t.silhouette.x, y: t.silhouette.y, aire: 0 });
  const obstacles = fixes.length ? CORPS.map((o) => ({ ...o, l: o.w, h: o.ht })) : [];
  const groupes = themes.filter((t) => !t.parent && !t.silhouette);
  for (const g of groupes) g.aire = g.l * g.h * 1.3;
  for (const t of themes.filter((x) => x.parent)) racine(t).aire += t.l * t.h * 1.3;
  for (const o of oeuvres) for (const t of o.themes) racine(t).aire += (CARTE.l * CARTE.h * 1.25) / o.themes.length;
  // Chaque groupe est un rectangle : son nom, élargi pour contenir son aire.
  for (const g of groupes) {
    const [s, p] = [g.l + g.h, g.l * g.h - g.aire * 1.05];
    const marge = Math.max(40, (-s + Math.sqrt(Math.max(0, s * s - 4 * p))) / 2);
    g.w = g.l + Math.max(260, marge); // deux noms côte à côte ne doivent pas se lire comme un seul
    g.ht = g.h + marge;
  }
  const total = [...groupes, ...obstacles].reduce((s, g) => s + g.w * g.ht, 0) * 0.9;
  const largeur = Math.sqrt(total * 2.1);
  const hauteur = total / largeur;
  const emotions = groupes.filter((g) => g.emotion);
  groupes.forEach((g, i) => {
    const rang = emotions.indexOf(g);
    const place = rang >= 0
      ? [Math.cos((rang / emotions.length) * 2 * Math.PI) * 0.27, Math.sin((rang / emotions.length) * 2 * Math.PI) * 0.24]
      : (reglages.categories[g.categorie] || {}).place || [0, 0];
    g.but = { x: place[0] * largeur, y: place[1] * hauteur };
    g.x = g.but.x + Math.cos(i * ANGLE_OR) * 40 * Math.sqrt(i);
    g.y = g.but.y + Math.sin(i * ANGLE_OR) * 40 * Math.sqrt(i);
  });

  const paires = relations.map((r) => [racine(parId.get(r.a)), racine(parId.get(r.b))]).filter(([a, b]) => a !== b);
  const TOURS = 700;
  for (let tour = 0; tour < TOURS + 500; tour++) {
    const force = Math.max(0, 1 - tour / TOURS);
    for (const g of groupes) {
      g.x += (g.but.x - g.x) * 0.03 * force;
      g.y += (g.but.y - g.y) * 0.03 * force;
    }
    for (const [a, b] of paires) {
      const dx = (b.x - a.x) * 0.012 * force;
      const dy = (b.y - a.y) * 0.012 * force;
      if (!a.silhouette) { a.x += dx; a.y += dy; }
      if (!b.silhouette) { b.x -= dx; b.y -= dy; }
    }
    for (let i = 0; i < groupes.length; i++) {
      for (let j = i + 1; j < groupes.length; j++) {
        const [a, b] = [groupes[i], groupes[j]];
        const dx = b.x - a.x || 0.1;
        const dy = b.y - a.y || 0.1;
        const tropX = (a.w + b.w) / 2 - Math.abs(dx);
        const tropY = (a.ht + b.ht) / 2 - Math.abs(dy);
        if (tropX <= 0 || tropY <= 0) continue;
        // On écarte dans le sens le plus court.
        if (tropX < tropY * ETIREMENT) { const p = Math.sign(dx) * tropX * 0.5; a.x -= p; b.x += p; }
        else { const p = Math.sign(dy) * tropY * 0.5; a.y -= p; b.y += p; }
      }
    }
    for (const g of groupes) {
      for (const o of obstacles) {
        const dx = g.x - o.x || 0.1;
        const dy = g.y - o.y || 0.1;
        const tropX = (g.w + o.w) / 2 - Math.abs(dx);
        const tropY = (g.ht + o.ht) / 2 - Math.abs(dy);
        if (tropX <= 0 || tropY <= 0) continue;
        if (tropX < tropY * ETIREMENT) g.x += Math.sign(dx) * tropX; else g.y += Math.sign(dy) * tropY;
      }
    }
  }

  // On resserre : chaque groupe glisse vers le centre tant qu'il ne touche personne.
  const heurte = (g, x, y) => [...groupes, ...obstacles].some((o) => o !== g && Math.abs(o.x - x) < (o.w + g.w) / 2 && Math.abs(o.y - y) < (o.ht + g.ht) / 2);
  for (let tour = 0, bouge = true; bouge && tour < 400; tour++) {
    bouge = false;
    for (const g of [...groupes].sort((a, b) => Math.hypot(a.x, a.y * 2) - Math.hypot(b.x, b.y * 2))) {
      const x = g.x - Math.sign(g.x) * 25;
      const y = g.y - Math.sign(g.y) * 25;
      if (Math.abs(g.x) > 25 && !heurte(g, x, g.y)) { g.x = x; bouge = true; }
      if (Math.abs(g.y) > 25 && !heurte(g, g.x, y)) { g.y = y; bouge = true; }
    }
  }

  const poses = [...groupes, ...obstacles].map(({ x, y, l, h }) => ({ x, y, l, h }));
  /** Première place libre en spirale autour d'un point. */
  function poser(n, cx, cy, { l, h }) {
    for (let i = 0; ; i++) {
      const rayon = 8 * Math.sqrt(i);
      n.x = cx + Math.cos(i * ANGLE_OR) * rayon * 1.25;
      n.y = cy + Math.sin(i * ANGLE_OR) * rayon;
      if (poses.every((p) => Math.abs(p.x - n.x) >= (p.l + l) / 2 || Math.abs(p.y - n.y) >= (p.h + h) / 2)) break;
    }
    poses.push({ x: n.x, y: n.y, l, h });
  }
  for (const t of themes.filter((x) => x.parent)) poser(t, racine(t).x, racine(t).y, t);
  for (const o of [...oeuvres].sort((a, b) => b.themes.length - a.themes.length)) {
    const n = o.themes.length || 1;
    poser(o, o.themes.reduce((s, t) => s + t.x, 0) / n, o.themes.reduce((s, t) => s + t.y, 0) / n, CARTE);
  }
  for (const t of themes) deplacer('theme', t.id, Math.round(t.x), Math.round(t.y));
  for (const o of oeuvres) deplacer('oeuvre', o.id, Math.round(o.x), Math.round(o.y));

  // Posts et commentaires retrouvent une place libre, près de ce qu'ils commentent.
  for (const { id } of db.prepare('SELECT id FROM posts ORDER BY id').all()) {
    const { x, y } = placeLibre('post');
    deplacer('post', id, x, y);
  }
  for (const c of db.prepare(`SELECT c.id, COALESCE(p.x, o.x, t.x, 0) x, COALESCE(p.y, o.y, t.y, 0) y FROM comments c
    LEFT JOIN posts p ON p.id = c.post_id LEFT JOIN oeuvres o ON o.id = c.oeuvre_id
    LEFT JOIN themes t ON t.id = c.theme_id ORDER BY c.id`).all()) {
    const { x, y } = placeLibre('comment', c);
    deplacer('comment', c.id, x, y);
  }
});
