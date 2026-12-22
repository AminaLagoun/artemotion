const { db } = require('../config/database');
const { placeLibre } = require('./position');

const SELECTION = 'SELECT p.*, u.pseudo FROM posts p JOIN users u ON u.id = p.user_id';

module.exports = {
  all: () => db.prepare(`${SELECTION} ORDER BY p.id DESC`).all(),
  find: (id) => db.prepare(`${SELECTION} WHERE p.id = ?`).get(id),

  create(p) {
    return db.prepare(`INSERT INTO posts (user_id, titre, type, texte, url, image, x, y)
      VALUES (@user_id, @titre, @type, @texte, @url, @image, @x, @y)`)
      .run({ ...p, ...placeLibre('post') }).lastInsertRowid;
  },

  update: (id, p) => db.prepare(`UPDATE posts SET titre = @titre, type = @type, texte = @texte,
    url = @url, image = @image WHERE id = @id`).run({ ...p, id }),

  delete: (id) => db.prepare('DELETE FROM posts WHERE id = ?').run(id),
};
