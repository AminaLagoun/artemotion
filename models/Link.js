// Traits tracés à la main sur la carte, entre une `source` et une `cible`. Un trait peut porter un texte, un lien ou une image.
// Ce fichier utilise db, la base de données.

const { db } = require('../config/database');

// Un trait entre deux thèmes tracé par un membre n'est visible que de lui. Tous les autres sont communs.
const PRIVE = "(l.source_type = 'theme' AND l.cible_type = 'theme' AND u.role <> 'admin')";
const SELECTION = `SELECT l.*, u.pseudo, ${PRIVE} AS prive FROM links l JOIN users u ON u.id = l.user_id`;

module.exports = {
  /** Traits que cette personne peut voir ; sans personne, ceux que tout le monde voit. */
  visibles: (user) => db.prepare(`${SELECTION} WHERE NOT ${PRIVE} OR l.user_id = ? ORDER BY l.id`).all(user ? user.id : null),
  // Un seul trait, d'après son numéro.
  find: (id) => db.prepare(`${SELECTION} WHERE l.id = ?`).get(id),

  /** Images des traits accrochés à un élément, à effacer avec lui. */
  imagesDe: (type, id) => db.prepare(`SELECT image FROM links WHERE image <> '' AND
    ((source_type = @type AND source_id = @id) OR (cible_type = @type AND cible_id = @id))`)
    .all({ type, id }).map((l) => l.image),

  // Enregistre un trait et renvoie son numéro. Chaque @nom est remplacé par la valeur du même nom.
  create: (l) => db.prepare(`
    INSERT INTO links (user_id, source_type, source_id, cible_type, cible_id, type, texte, url, image)
    VALUES (@user_id, @source_type, @source_id, @cible_type, @cible_id, @type, @texte, @url, @image)`)
    .run(l).lastInsertRowid,

  // Supprime un trait.
  delete: (id) => db.prepare('DELETE FROM links WHERE id = ?').run(id),
};
