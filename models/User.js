// Comptes et sessions. Une session retient qu'une personne est connectée, pendant 30 jours.
// Le mot de passe n'est jamais enregistré : on en garde une empreinte, dont on ne peut pas revenir au mot de passe.
// Ce fichier utilise crypto (calcule les empreintes, tire des valeurs au hasard) et db, la base de données.

const crypto = require('crypto');
const { db } = require('../config/database');

// Durée d'une session, en millisecondes.
const DUREE_SESSION = 30 * 24 * 3600 * 1000;
// Empreinte d'un jeton de session : même en lisant la base, on ne peut pas prendre la place de quelqu'un.
const empreinte = (jeton) => crypto.createHash('sha256').update(jeton).digest('hex');

// Empreinte d'un mot de passe. Le « sel », tiré au hasard, donne deux empreintes différentes pour deux mots identiques.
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

  // E-mail et téléphone d'un compte : les lire, puis les changer.
  contact: (id) => db.prepare('SELECT email, telephone FROM users WHERE id = ?').get(id),
  modifierContact: (id, { email, telephone }) =>
    db.prepare('UPDATE users SET email = ?, telephone = ? WHERE id = ?').run(email, telephone, id),

  // Crée un compte et renvoie son numéro.
  create({ pseudo, motDePasse, role = 'user', email = '', telephone = '' }) {
    return db.prepare('INSERT INTO users (pseudo, mot_de_passe, role, email, telephone) VALUES (?, ?, ?, ?, ?)')
      .run(pseudo, hacher(motDePasse), role, email, telephone).lastInsertRowid;
  },

  // Donne le rôle d'administrateur.
  promouvoir: (id) => db.prepare("UPDATE users SET role = 'admin' WHERE id = ?").run(id),

  // Renvoie la personne si le mot de passe est bon, sinon null.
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

  // Crée une session et renvoie son jeton, placé ensuite dans le cookie. Les sessions périmées sont nettoyées au passage.
  ouvrirSession(userId) {
    const jeton = crypto.randomBytes(32).toString('hex');
    db.prepare('DELETE FROM sessions WHERE expire_le < ?').run(Date.now());
    db.prepare('INSERT INTO sessions (jeton, user_id, expire_le) VALUES (?, ?, ?)')
      .run(empreinte(jeton), userId, Date.now() + DUREE_SESSION);
    return jeton;
  },

  // Retrouve la personne connectée d'après le jeton de son cookie.
  parSession: (jeton) => db.prepare(`
    SELECT u.id, u.pseudo, u.role FROM sessions s JOIN users u ON u.id = s.user_id
    WHERE s.jeton = ? AND s.expire_le > ?`).get(empreinte(jeton), Date.now()),

  // Oublie une session, lors de la déconnexion.
  fermerSession: (jeton) => db.prepare('DELETE FROM sessions WHERE jeton = ?').run(empreinte(jeton)),
};

module.exports = User;
