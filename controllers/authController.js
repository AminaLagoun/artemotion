const User = require('../models/User');
const { COOKIE, lireCookie } = require('../middleware/auth');

const texte = (v) => (typeof v === 'string' ? v : '');

function connecter(req, res, id) {
  res.cookie(COOKIE, User.ouvrirSession(id), {
    httpOnly: true, sameSite: 'lax', secure: req.secure, maxAge: User.DUREE_SESSION,
  });
  res.redirect('/');
}

const afficher = (res, vue, pseudo = '', erreurs = []) =>
  res.status(erreurs.length ? 422 : 200).render(`auth/${vue}`, { pseudo, erreurs });

module.exports = {
  formConnexion: (req, res) => afficher(res, 'connexion'),
  formInscription: (req, res) => afficher(res, 'inscription'),

  connexion(req, res) {
    const pseudo = texte(req.body.pseudo).trim();
    const user = User.authentifier(pseudo, texte(req.body.motDePasse));
    if (!user) return afficher(res, 'connexion', pseudo, ['Pseudo ou mot de passe incorrect.']);
    connecter(req, res, user.id);
  },

  inscription(req, res) {
    const pseudo = texte(req.body.pseudo).trim();
    const motDePasse = texte(req.body.motDePasse);
    const erreurs = [];
    if (!/^[\p{L}\p{N}_-]{3,24}$/u.test(pseudo)) {
      erreurs.push('Le pseudo doit faire 3 à 24 caractères : lettres, chiffres, tiret ou souligné.');
    } else if (User.findByPseudo(pseudo)) erreurs.push('Ce pseudo est déjà pris.');
    if (motDePasse.length < 8 || motDePasse.length > 200) {
      erreurs.push('Le mot de passe doit faire au moins 8 caractères.');
    }
    if (erreurs.length) return afficher(res, 'inscription', pseudo, erreurs);
    connecter(req, res, User.create({ pseudo, motDePasse }));
  },

  deconnexion(req, res) {
    const jeton = lireCookie(req);
    if (jeton) User.fermerSession(jeton);
    res.clearCookie(COOKIE);
    res.redirect('/');
  },
};
