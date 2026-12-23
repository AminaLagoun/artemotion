const { db } = require('../config/database');
const { placeLibre } = require('./position');

function enregistrerThemes(oeuvreId, themes) {
  db.prepare('DELETE FROM oeuvre_themes WHERE oeuvre_id = ?').run(oeuvreId);
  const ajout = db.prepare('INSERT OR IGNORE INTO oeuvre_themes (oeuvre_id, theme_id) VALUES (?, ?)');
  for (const id of themes) ajout.run(oeuvreId, id);
}

const SANS_CONTENU = { lien: '', texte: '', image: '', pdf: '' };

const themesDe = (id) => db.prepare(`
  SELECT t.* FROM themes t JOIN oeuvre_themes ot ON ot.theme_id = t.id
  WHERE ot.oeuvre_id = ? ORDER BY t.id`).all(id);

module.exports = {
  SUPPORTS: ['Livre', 'BD', 'Peinture', 'Film', 'Série', 'Théâtre', 'Musique', 'Danse', 'Photographie', 'Jeu vidéo', 'Autre'],

  all: () => db.prepare('SELECT * FROM oeuvres ORDER BY titre').all()
    .map((o) => ({ ...o, themes: themesDe(o.id) })),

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

  update: db.transaction((id, o) => {
    db.prepare(`UPDATE oeuvres SET titre = @titre, auteur = @auteur, edition = @edition,
      date = @date, support = @support, lien = @lien, texte = @texte, image = @image, pdf = @pdf
      WHERE id = @id`).run({ ...o, id });
    enregistrerThemes(id, o.themes);
  }),

  ajouterThemes(id, themes) {
    const ajout = db.prepare('INSERT OR IGNORE INTO oeuvre_themes (oeuvre_id, theme_id) VALUES (?, ?)');
    for (const theme of themes) ajout.run(id, theme);
  },

  delete: (id) => db.prepare('DELETE FROM oeuvres WHERE id = ?').run(id),
};
