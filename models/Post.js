const { db } = require('../config/database');
const { placeLibre } = require('./position');

const THEMES_MIN = 2;
const THEMES_MAX = 4;

const themesDe = (id) => db.prepare(`SELECT t.* FROM themes t JOIN post_themes pt ON pt.theme_id = t.id
  WHERE pt.post_id = ? ORDER BY t.id`).all(id);

function enregistrerThemes(id, themes) {
  db.prepare('DELETE FROM post_themes WHERE post_id = ?').run(id);
  const ajout = db.prepare('INSERT INTO post_themes (post_id, theme_id) VALUES (?, ?)');
  for (const theme of themes) ajout.run(id, theme);
}

const avecThemes = (post) => post && { ...post, themes: themesDe(post.id) };

const SELECTION = 'SELECT p.*, u.pseudo FROM posts p JOIN users u ON u.id = p.user_id';

module.exports = {
  THEMES_MIN,
  THEMES_MAX,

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

  update: db.transaction((id, p) => {
    db.prepare(`UPDATE posts SET titre = @titre, type = @type, texte = @texte,
      url = @url, image = @image WHERE id = @id`).run({ ...p, id });
    enregistrerThemes(id, p.themes);
  }),

  delete: (id) => db.prepare('DELETE FROM posts WHERE id = ?').run(id),
};
