// Thèmes dans la base. Les médias et les commentaires d'un thème sont lus par Media.js et Comment.js.
// Ce fichier utilise db (la base) et placeLibre (trouve une place vide sur la carte).

const { db } = require('../config/database');
const { placeLibre } = require('./position');

// Couleurs données à tour de rôle aux nouveaux thèmes.
const COULEURS = ['#0b7285', '#a61e6b', '#5c7a12', '#c0392b', '#2f58c4', '#7a4fbf'];

module.exports = {
  /** Identifiants cochés dans un formulaire : seulement des thèmes qui existent, chacun une fois. */
  lireChoix(valeurs) {
    const existants = new Set(db.prepare('SELECT id FROM themes').all().map((t) => t.id));
    return [...new Set([].concat(valeurs || []).map(Number))].filter((id) => existants.has(id));
  },

  // Lectures : tous les thèmes, un seul d'après son numéro, un seul d'après son nom.
  all: () => db.prepare('SELECT * FROM themes ORDER BY id').all(),
  find: (id) => db.prepare('SELECT * FROM themes WHERE id = ?').get(id),
  findByNom: (nom) => db.prepare('SELECT * FROM themes WHERE nom = ?').get(nom),

  /** Retrouve un thème par son nom d'origine, même s'il a été renommé : import, hiérarchie, dossiers Drive. */
  retrouver: (nom) => db.prepare(`SELECT * FROM themes WHERE nom_origine = ? OR (nom_origine = '' AND nom = ?)
    ORDER BY nom_origine = '' LIMIT 1`).get(nom, nom),

  // Catégories déjà utilisées, proposées dans le formulaire.
  categories: () => db.prepare("SELECT DISTINCT categorie FROM themes WHERE categorie <> '' ORDER BY categorie").pluck().all(),

  // Enregistre les changements. Au premier renommage, l'ancien nom est gardé dans `nom_origine`.
  update: (id, t) => db.prepare(`UPDATE themes SET categorie = @categorie, couleur_choisie = @couleur_choisie,
    nom_origine = CASE WHEN nom_origine = '' AND nom <> @nom THEN nom ELSE nom_origine END, nom = @nom WHERE id = @id`)
    .run({ id, nom: t.nom, categorie: t.categorie, couleur_choisie: t.couleur_choisie }),

  // Crée un thème. Sans place donnée, il se met au premier endroit libre de la carte.
  create({ nom, couleur, x, y, categorie = '' }) {
    const total = db.prepare('SELECT COUNT(*) n FROM themes').get().n;
    const place = x === undefined ? placeLibre('theme') : { x, y };
    return db.prepare('INSERT INTO themes (nom, couleur, x, y, categorie) VALUES (?, ?, ?, ?, ?)')
      .run(nom, couleur || COULEURS[total % COULEURS.length], place.x, place.y, categorie).lastInsertRowid;
  },

  // Change la catégorie d'un thème.
  classer: (id, categorie) => db.prepare('UPDATE themes SET categorie = ? WHERE id = ?').run(categorie, id),

  // Supprime un thème : ses médias, ses commentaires et ses liens avec les œuvres partent avec lui.
  delete: (id) => db.prepare('DELETE FROM themes WHERE id = ?').run(id),
  // Œuvres reliées à un thème.
  oeuvres: (id) => db.prepare(`
    SELECT o.* FROM oeuvres o JOIN oeuvre_themes ot ON ot.oeuvre_id = o.id
    WHERE ot.theme_id = ? ORDER BY o.titre`).all(id),
};
