const User = require('../models/User');

const COOKIE = 'artemotion_session';

function lireCookie(req) {
  const trouve = (req.headers.cookie || '').split(';').map((c) => c.trim())
    .find((c) => c.startsWith(`${COOKIE}=`));
  return trouve ? trouve.slice(COOKIE.length + 1) : null;
}

function erreur(status, message) {
  return Object.assign(new Error(message), { status, expose: true });
}

const estAdmin = (user) => Boolean(user && user.role === 'admin');
const estProprietaire = (user, ligne) => Boolean(user && ligne.user_id === user.id);

/** Page de Paramètres d'où vient une suppression, si la demande en vient. */
function retourAdmin(req) {
  const { retour } = req.body || {};
  return estAdmin(req.user) && typeof retour === 'string' && /^\/admin\/[a-z]+(\?[\w%+&=.*-]*)?$/.test(retour) ? retour : null;
}

module.exports = {
  retourAdmin,
  COOKIE,
  lireCookie,
  erreur,
  estAdmin,
  estProprietaire,

  chargerUtilisateur(req, res, next) {
    const jeton = lireCookie(req);
    req.user = (jeton && User.parSession(jeton)) || null;
    Object.assign(res.locals, { user: req.user, estAdmin, estProprietaire });
    next();
  },

  /** Protection CSRF : une écriture doit venir de notre propre site. */
  memeOrigine(req, res, next) {
    const { origin, host } = req.headers;
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method) || !origin) return next();
    if (origin === `http://${host}` || origin === `https://${host}`) return next();
    next(erreur(403, 'Requête refusée : elle provient d’un autre site.'));
  },

  connecte(req, res, next) {
    if (req.user) return next();
    if (req.path.startsWith('/api/')) return next(erreur(401, 'Connectez-vous pour continuer.'));
    res.redirect('/connexion');
  },

  admin(req, res, next) {
    if (!req.user) return res.redirect('/connexion');
    next(estAdmin(req.user) ? undefined : erreur(403, 'Cette page est réservée aux administrateurs.'));
  },
};
