// Œuvres dans la base. La table oeuvre_themes relie chaque œuvre à un ou plusieurs thèmes.
// Ce fichier utilise db (la base) et placeLibre (trouve une place vide sur la carte).
// « db.transaction » : tout est enregistré, ou rien. Une panne au milieu ne laisse pas une œuvre à moitié créée.

const { db } = require('../config/database');
const { placeLibre } = require('./position');

// Remplace les thèmes d'une œuvre par ceux qui sont donnés.
function enregistrerThemes(oeuvreId, themes) {
  db.prepare('DELETE FROM oeuvre_themes WHERE oeuvre_id = ?').run(oeuvreId);
  const ajout = db.prepare('INSERT OR IGNORE INTO oeuvre_themes (oeuvre_id, theme_id) VALUES (?, ?)');
  for (const id of themes) ajout.run(oeuvreId, id);
}

// Valeurs vides, pour les œuvres créées sans lien, texte, image ni PDF.
const SANS_CONTENU = { lien: '', texte: '', image: '', pdf: '' };

// Thèmes d'une œuvre.
const themesDe = (id) => db.prepare(`
  SELECT t.* FROM themes t JOIN oeuvre_themes ot ON ot.theme_id = t.id
  WHERE ot.oeuvre_id = ? ORDER BY t.id`).all(id);

module.exports = {
  // Supports proposés dans le formulaire.
  SUPPORTS: ['Livre', 'BD', 'Peinture', 'Film', 'Série', 'Théâtre', 'Musique', 'Danse', 'Photographie', 'Jeu vidéo', 'Autre'],

  // Toutes les œuvres, par ordre alphabétique, avec leurs thèmes.
  all: () => db.prepare('SELECT * FROM oeuvres ORDER BY titre').all()
    .map((o) => ({ ...o, themes: themesDe(o.id) })),

  // Une seule œuvre avec ses thèmes, ou undefined si elle n'existe pas.
  find(id) {
    const oeuvre = db.prepare('SELECT * FROM oeuvres WHERE id = ?').get(id);
    return oeuvre && { ...oeuvre, themes: themesDe(id) };
  },

  /** La nouvelle œuvre se place au plus près du centre de ses thèmes. */
  create: db.transaction((o) => {
    const centre = db.prepare(`SELECT AVG(x) x, AVG(y) y FROM themes
      WHERE id IN (${o.themes.map(() => '?').join(',')})`).get(...o.themes);
    const { x, y } = placeLibre('oeuvre', { x: centre.x || 0, y: centre.y || 0 });
    const id = db.prepare(`
      INSERT INTO oeuvres (user_id, titre, auteur, edition, date, support, lien, texte, image, pdf, x, y)
      VALUES (@user_id, @titre, @auteur, @edition, @date, @support, @lien, @texte, @image, @pdf, @x, @y)`)
      .run({ ...SANS_CONTENU, ...o, x, y }).lastInsertRowid;
    enregistrerThemes(id, o.themes);
    return id;
  }),

  // Enregistre les changements d'une œuvre et de ses thèmes.
  update: db.transaction((id, o) => {
    db.prepare(`UPDATE oeuvres SET titre = @titre, auteur = @auteur, edition = @edition,
      date = @date, support = @support, lien = @lien, texte = @texte, image = @image, pdf = @pdf
      WHERE id = @id`).run({ ...o, id });
    enregistrerThemes(id, o.themes);
  }),

  // Ajoute des thèmes sans retirer les anciens : utilisé par l'import de Notion.
  ajouterThemes(id, themes) {
    const ajout = db.prepare('INSERT OR IGNORE INTO oeuvre_themes (oeuvre_id, theme_id) VALUES (?, ?)');
    for (const theme of themes) ajout.run(id, theme);
  },

  // Supprime une œuvre ; ses liens avec les thèmes et ses commentaires partent avec elle.
  delete: (id) => db.prepare('DELETE FROM oeuvres WHERE id = ?').run(id),
};
