const { db } = require('../config/database');
const { placeLibre, deplacer } = require('./position');

const CARTE = { l: 240, h: 130 }; // encombrement d'une œuvre, marge comprise

/** Encombrement d'un nom de thème, qui passe à la ligne au-delà de 560 px (voir noeuds.js). */
function tailleTheme(nom) {
  const lignes = [''];
  for (const mot of nom.split(' ')) {
    const suite = `${lignes[lignes.length - 1]} ${mot}`.trim();
    if (suite.length * 37 > 560 && lignes[lignes.length - 1]) lignes.push(mot);
    else lignes[lignes.length - 1] = suite;
  }
  return { l: Math.max(...lignes.map((m) => m.length)) * 38 + 70, h: lignes.length * 90 + 40 };
}

/**
 * Redispose toute la carte : les thèmes qui partagent des œuvres se rapprochent,
 * puis chaque œuvre prend la place libre la plus proche du centre de ses thèmes.
 */
module.exports = db.transaction(() => {
  const liens = db.prepare('SELECT oeuvre_id, theme_id FROM oeuvre_themes').all();
  const themes = db.prepare('SELECT id, nom FROM themes ORDER BY id').all().map((t, i, tous) => {
    const taille = tailleTheme(t.nom);
    const n = liens.filter((l) => l.theme_id === t.id).length;
    const angle = i * 2.399963; // angle d'or : départ régulier et reproductible
    const rayon = 420 * Math.sqrt(i + 0.5) * Math.min(1, 40 / tous.length + 0.5);
    return {
      ...t, ...taille, n, r: Math.sqrt((taille.l * taille.h + n * CARTE.l * CARTE.h) * 1.35 / Math.PI) + 30,
      x: Math.cos(angle) * rayon, y: Math.sin(angle) * rayon,
    };
  });
  const parId = new Map(themes.map((t) => [t.id, t]));
  const oeuvres = db.prepare('SELECT id FROM oeuvres ORDER BY id').all()
    .map((o) => ({ id: o.id, themes: liens.filter((l) => l.oeuvre_id === o.id).map((l) => parId.get(l.theme_id)) }));

  const paires = [];
  for (const o of oeuvres) {
    o.themes.forEach((a, i) => o.themes.slice(i + 1).forEach((b) => paires.push([a, b])));
  }
  for (let tour = 0; tour < 600; tour++) {
    const force = 1 - tour / 600;
    for (const t of themes) { t.x -= t.x * 0.02 * force; t.y -= t.y * 0.035 * force; }
    for (const [a, b] of paires) {
      const dx = (b.x - a.x) * 0.03 * force;
      const dy = (b.y - a.y) * 0.03 * force;
      a.x += dx; a.y += dy; b.x -= dx; b.y -= dy;
    }
    for (let i = 0; i < themes.length; i++) {
      for (let j = i + 1; j < themes.length; j++) {
        const [a, b] = [themes[i], themes[j]];
        const dx = b.x - a.x || 0.1;
        const dy = b.y - a.y || 0.1;
        const d = Math.hypot(dx, dy);
        const trop = a.r + b.r - d;
        if (trop > 0) {
          const [px, py] = [(dx / d) * trop / 2, (dy / d) * trop / 2];
          a.x -= px; a.y -= py; b.x += px; b.y += py;
        }
      }
    }
  }

  const poses = themes.map((t) => ({ x: t.x, y: t.y, l: t.l, h: t.h }));
  const libre = (x, y) => poses.every((p) => Math.abs(p.x - x) >= (p.l + CARTE.l) / 2 || Math.abs(p.y - y) >= (p.h + CARTE.h) / 2);
  // Les œuvres partagées d'abord : elles ont la place la plus contrainte, entre leurs thèmes.
  for (const o of [...oeuvres].sort((a, b) => b.themes.length - a.themes.length)) {
    const n = o.themes.length || 1;
    const cx = o.themes.reduce((s, t) => s + t.x, 0) / n;
    const cy = o.themes.reduce((s, t) => s + t.y, 0) / n;
    for (let i = 0; ; i++) {
      const rayon = 7 * Math.sqrt(i);
      o.x = cx + Math.cos(i * 2.399963) * rayon * 1.25;
      o.y = cy + Math.sin(i * 2.399963) * rayon;
      if (libre(o.x, o.y)) break;
    }
    poses.push({ x: o.x, y: o.y, ...CARTE });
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
