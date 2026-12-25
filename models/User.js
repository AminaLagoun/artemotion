const crypto = require('crypto');
const { db } = require('../config/database');

const DUREE_SESSION = 30 * 24 * 3600 * 1000;
const empreinte = (jeton) => crypto.createHash('sha256').update(jeton).digest('hex');

function hacher(motDePasse) {
  const sel = crypto.randomBytes(16).toString('hex');
  return `${sel}:${crypto.scryptSync(motDePasse, sel, 64).toString('hex')}`;
}

const User = {
  DUREE_SESSION,

  // `find` et `parSession` ne donnent jamais l'e-mail ni le téléphone : seuls `all` et `contact` les lisent.
  all: () => db.prepare('SELECT id, pseudo, role, email, telephone, cree_le FROM users ORDER BY pseudo').all(),
  find: (id) => db.prepare('SELECT id, pseudo, role FROM users WHERE id = ?').get(id),
  findByPseudo: (pseudo) => db.prepare('SELECT id, pseudo, role FROM users WHERE pseudo = ?').get(pseudo),

  contact: (id) => db.prepare('SELECT email, telephone FROM users WHERE id = ?').get(id),
  modifierContact: (id, { email, telephone }) =>
    db.prepare('UPDATE users SET email = ?, telephone = ? WHERE id = ?').run(email, telephone, id),

  create({ pseudo, motDePasse, role = 'user', email = '', telephone = '' }) {
    return db.prepare('INSERT INTO users (pseudo, mot_de_passe, role, email, telephone) VALUES (?, ?, ?, ?, ?)')
      .run(pseudo, hacher(motDePasse), role, email, telephone).lastInsertRowid;
  },

  promouvoir: (id) => db.prepare("UPDATE users SET role = 'admin' WHERE id = ?").run(id),

  authentifier(pseudo, motDePasse) {
    const user = db.prepare('SELECT * FROM users WHERE pseudo = ?').get(pseudo);
    if (!user) return null;
    const [sel, attendu] = user.mot_de_passe.split(':');
    const obtenu = crypto.scryptSync(motDePasse, sel, 64);
    return crypto.timingSafeEqual(obtenu, Buffer.from(attendu, 'hex')) ? user : null;
  },

  /** Supprime le compte, ses posts, ses commentaires et ses traits. Renvoie les images à effacer. */
  delete: db.transaction((id) => {
    const images = db.prepare(`
      SELECT image FROM posts WHERE user_id = @id AND image <> ''
      UNION SELECT image FROM links WHERE user_id = @id AND image <> ''`).all({ id });
    db.prepare('DELETE FROM users WHERE id = ?').run(id);
    return images.map((i) => i.image);
  }),

  ouvrirSession(userId) {
    const jeton = crypto.randomBytes(32).toString('hex');
    db.prepare('DELETE FROM sessions WHERE expire_le < ?').run(Date.now());
    db.prepare('INSERT INTO sessions (jeton, user_id, expire_le) VALUES (?, ?, ?)')
      .run(empreinte(jeton), userId, Date.now() + DUREE_SESSION);
    return jeton;
  },

  parSession: (jeton) => db.prepare(`
    SELECT u.id, u.pseudo, u.role FROM sessions s JOIN users u ON u.id = s.user_id
    WHERE s.jeton = ? AND s.expire_le > ?`).get(empreinte(jeton), Date.now()),

  fermerSession: (jeton) => db.prepare('DELETE FROM sessions WHERE jeton = ?').run(empreinte(jeton)),
};

module.exports = User;
