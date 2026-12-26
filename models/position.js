// Places sur la carte : trouver un endroit libre, déplacer un élément, garder les places propres à un membre.
// Ce fichier utilise db (la base) et decrire (Hierarchie), pour connaître la taille de chaque thème.

const { db } = require('../config/database');
const { decrire } = require('./Hierarchie');

// Tables dont les lignes sont posées sur la carte, avec leur encombrement [largeur, hauteur].
const TABLES = { theme: 'themes', oeuvre: 'oeuvres', post: 'posts', comment: 'comments' };
const TAILLES = { theme: [340, 130], oeuvre: [240, 120], post: [240, 170], comment: [220, 110] };

// Place et taille de tout ce qui est déjà sur la carte.
function tousLesNoeuds() {
  return Object.entries(TABLES).flatMap(([type, table]) => {
    if (type === 'theme') return decrire().themes.map(({ x, y, l, h }) => ({ x, y, l, h }));
    const [l, h] = TAILLES[type];
    return db.prepare(`SELECT x, y FROM ${table}`).all().map((n) => ({ ...n, l, h }));
  });
}

/** Première place libre en spirale autour d'un point, sans recouvrir un autre élément. */
function placeLibre(type, centre = { x: 0, y: 0 }) {
  const noeuds = tousLesNoeuds();
  const [l, h] = TAILLES[type];
  const libre = (x, y) => noeuds.every((n) => Math.abs(n.x - x) >= (l + n.l) / 2 || Math.abs(n.y - y) >= (h + n.h) / 2);
  for (let i = 0; i < 6000; i++) {
    const angle = i * 0.5;
    const rayon = i * 2;
    const x = Math.round(centre.x + Math.cos(angle) * rayon);
    const y = Math.round(centre.y + Math.sin(angle) * rayon * 0.7);
    if (libre(x, y)) return { x, y };
  }
  return centre;
}

// Enregistre une place commune, visible par tout le monde.
function deplacer(type, id, x, y) {
  db.prepare(`UPDATE ${TABLES[type]} SET x = ?, y = ? WHERE id = ?`).run(x, y, id);
}

/** Places choisies par un membre pour lui seul : id du thème -> { x, y }. */
const personnelles = (userId) => new Map(db.prepare('SELECT theme_id, x, y FROM positions_membres WHERE user_id = ?').all(userId)
  .map(({ theme_id, x, y }) => [theme_id, { x, y }]));

// Enregistre la place d'un thème pour un seul membre, ou la remplace s'il en avait déjà choisi une.
function deplacerPourMembre(userId, themeId, x, y) {
  db.prepare(`INSERT INTO positions_membres (user_id, theme_id, x, y) VALUES (?, ?, ?, ?)
    ON CONFLICT (user_id, theme_id) DO UPDATE SET x = excluded.x, y = excluded.y`).run(userId, themeId, x, y);
}

// Oublie toutes les places choisies par un membre.
const oublierPersonnelles = (userId) => db.prepare('DELETE FROM positions_membres WHERE user_id = ?').run(userId);

// Lit un élément d'après son type et son numéro. Un type inconnu est refusé.
function trouver(type, id) {
  if (!Object.prototype.hasOwnProperty.call(TABLES, type)) return undefined;
  return db.prepare(`SELECT * FROM ${TABLES[type]} WHERE id = ?`).get(id);
}

module.exports = { placeLibre, deplacer, trouver, personnelles, deplacerPourMembre, oublierPersonnelles };
