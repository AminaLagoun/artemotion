// Commentaires dans la base. Un modèle est le seul endroit où l'on écrit du SQL, la langue des bases de données :
// SELECT lit, INSERT ajoute, UPDATE modifie, DELETE supprime. Chaque « ? » est remplacé par une valeur,
// sans danger même si une personne y a écrit du code.
// Dans tous les modèles : .get() renvoie une ligne, .all() toutes les lignes, .run() exécute un changement.
//
// Ce fichier utilise db (la base) et placeLibre (trouve une place vide sur la carte).

const { db } = require('../config/database');
const { placeLibre } = require('./position');

// Début commun des lectures : le commentaire et le pseudo de son auteur.
const SELECTION = 'SELECT c.*, u.pseudo FROM comments c JOIN users u ON u.id = c.user_id';

// Lectures : tous, un seul, puis ceux d'un post, d'une œuvre ou d'un thème.
module.exports = {
  all: () => db.prepare(`${SELECTION} ORDER BY c.id`).all(),
  find: (id) => db.prepare(`${SELECTION} WHERE c.id = ?`).get(id),
  duPost: (id) => db.prepare(`${SELECTION} WHERE c.post_id = ? ORDER BY c.id`).all(id),
  deLOeuvre: (id) => db.prepare(`${SELECTION} WHERE c.oeuvre_id = ? ORDER BY c.id`).all(id),
  duTheme: (id) => db.prepare(`${SELECTION} WHERE c.theme_id = ? ORDER BY c.id`).all(id),

  /** `parent` est le post, l'œuvre ou le thème commenté ; sans parent, le commentaire est libre. */
  create({ user_id, post_id = null, oeuvre_id = null, theme_id = null, texte }, parent) {
    const { x, y } = placeLibre('comment', parent && { x: parent.x, y: parent.y });
    return db.prepare(`INSERT INTO comments (user_id, post_id, oeuvre_id, theme_id, texte, x, y)
      VALUES (?, ?, ?, ?, ?, ?, ?)`).run(user_id, post_id, oeuvre_id, theme_id, texte, x, y).lastInsertRowid;
  },

  // Modifie le texte, ou supprime le commentaire.
  update: (id, texte) => db.prepare('UPDATE comments SET texte = ? WHERE id = ?').run(texte, id),
  delete: (id) => db.prepare('DELETE FROM comments WHERE id = ?').run(id),
};
