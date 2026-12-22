const { db } = require('../config/database');
const { placeLibre } = require('./position');

const COULEURS = ['#0b7285', '#a61e6b', '#5c7a12', '#c0392b', '#2f58c4', '#7a4fbf'];

module.exports = {
  all: () => db.prepare('SELECT * FROM themes ORDER BY id').all(),
  find: (id) => db.prepare('SELECT * FROM themes WHERE id = ?').get(id),
  findByNom: (nom) => db.prepare('SELECT * FROM themes WHERE nom = ?').get(nom),

  create({ nom, couleur, x, y, categorie = '' }) {
    const total = db.prepare('SELECT COUNT(*) n FROM themes').get().n;
    const place = x === undefined ? placeLibre('theme') : { x, y };
    return db.prepare('INSERT INTO themes (nom, couleur, x, y, categorie) VALUES (?, ?, ?, ?, ?)')
      .run(nom, couleur || COULEURS[total % COULEURS.length], place.x, place.y, categorie).lastInsertRowid;
  },

  classer: (id, categorie) => db.prepare('UPDATE themes SET categorie = ? WHERE id = ?').run(categorie, id),

  delete: (id) => db.prepare('DELETE FROM themes WHERE id = ?').run(id),
  oeuvres: (id) => db.prepare(`
    SELECT o.* FROM oeuvres o JOIN oeuvre_themes ot ON ot.oeuvre_id = o.id
    WHERE ot.theme_id = ? ORDER BY o.titre`).all(id),
};
