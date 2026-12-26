// Posts dans la base. La table post_themes relie chaque post à ses thèmes.
// Ce fichier utilise db (la base) et placeLibre (trouve une place vide sur la carte).
// « db.transaction » : tout est enregistré, ou rien.

const { db } = require('../config/database');
const { placeLibre } = require('./position');

// Nombre de thèmes demandé : pour changer la règle, il suffit de changer ces deux chiffres.
const THEMES_MIN = 2;
const THEMES_MAX = 4;

// Thèmes d'un post.
const themesDe = (id) => db.prepare(`SELECT t.* FROM themes t JOIN post_themes pt ON pt.theme_id = t.id
  WHERE pt.post_id = ? ORDER BY t.id`).all(id);

// Remplace les thèmes d'un post par ceux qui sont donnés.
function enregistrerThemes(id, themes) {
  db.prepare('DELETE FROM post_themes WHERE post_id = ?').run(id);
  const ajout = db.prepare('INSERT INTO post_themes (post_id, theme_id) VALUES (?, ?)');
  for (const theme of themes) ajout.run(id, theme);
}

// Ajoute ses thèmes à un post lu dans la base ; laisse passer « rien » si le post n'existe pas.
const avecThemes = (post) => post && { ...post, themes: themesDe(post.id) };

// Début commun des lectures : le post et le pseudo de son auteur.
const SELECTION = 'SELECT p.*, u.pseudo FROM posts p JOIN users u ON u.id = p.user_id';

module.exports = {
  THEMES_MIN,
  THEMES_MAX,

  // Tous les posts, du plus récent au plus ancien, ou un seul d'après son numéro.
  all: () => db.prepare(`${SELECTION} ORDER BY p.id DESC`).all().map(avecThemes),
  find: (id) => avecThemes(db.prepare(`${SELECTION} WHERE p.id = ?`).get(id)),

  /** Le nouveau post se place au plus près du centre de ses thèmes. */
  create: db.transaction((p) => {
    const { x, y } = db.prepare(`SELECT AVG(x) x, AVG(y) y FROM themes
      WHERE id IN (${p.themes.map(() => '?').join(',')})`).get(...p.themes);
    const id = db.prepare(`INSERT INTO posts (user_id, titre, type, texte, url, image, x, y)
      VALUES (@user_id, @titre, @type, @texte, @url, @image, @x, @y)`)
      .run({ ...p, ...placeLibre('post', { x, y }) }).lastInsertRowid;
    enregistrerThemes(id, p.themes);
    return id;
  }),

  // Enregistre les changements d'un post et de ses thèmes.
  update: db.transaction((id, p) => {
    db.prepare(`UPDATE posts SET titre = @titre, type = @type, texte = @texte,
      url = @url, image = @image WHERE id = @id`).run({ ...p, id });
    enregistrerThemes(id, p.themes);
  }),

  // Supprime un post ; ses commentaires partent avec lui.
  delete: (id) => db.prepare('DELETE FROM posts WHERE id = ?').run(id),
};
