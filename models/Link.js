const { db } = require('../config/database');

const SELECTION = 'SELECT l.*, u.pseudo FROM links l JOIN users u ON u.id = l.user_id';

module.exports = {
  all: () => db.prepare(`${SELECTION} ORDER BY l.id`).all(),
  find: (id) => db.prepare(`${SELECTION} WHERE l.id = ?`).get(id),

  /** Images des traits accrochés à un élément, à effacer avec lui. */
  imagesDe: (type, id) => db.prepare(`SELECT image FROM links WHERE image <> '' AND
    ((source_type = @type AND source_id = @id) OR (cible_type = @type AND cible_id = @id))`)
    .all({ type, id }).map((l) => l.image),

  create: (l) => db.prepare(`
    INSERT INTO links (user_id, source_type, source_id, cible_type, cible_id, type, texte, url, image)
    VALUES (@user_id, @source_type, @source_id, @cible_type, @cible_id, @type, @texte, @url, @image)`)
    .run(l).lastInsertRowid,

  delete: (id) => db.prepare('DELETE FROM links WHERE id = ?').run(id),
};
