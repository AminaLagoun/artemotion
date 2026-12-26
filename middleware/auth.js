// Qui est là, et qu'a-t-il le droit de faire ? Ces fonctions servent à tous les contrôleurs.
// Ce fichier utilise le modèle User, pour retrouver la personne connectée.

const User = require('../models/User');

// Nom du cookie de connexion : un petit texte que le navigateur garde et renvoie à chaque page.
const COOKIE = 'artemotion_session';

// Retrouve notre cookie parmi ceux envoyés par le navigateur, ou null.
function lireCookie(req) {
  const trouve = (req.headers.cookie || '').split(';').map((c) => c.trim())
    .find((c) => c.startsWith(`${COOKIE}=`));
  return trouve ? trouve.slice(COOKIE.length + 1) : null;
}

// Fabrique une erreur avec un numéro (404 introuvable, 403 interdit, 422 formulaire à corriger…).
// `expose` signifie que le message peut être montré à la personne.
function erreur(status, message) {
  return Object.assign(new Error(message), { status, expose: true });
}

// Deux questions posées partout : est-ce un administrateur ? cet élément lui appartient-il ?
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

  // Sur chaque page : lit le cookie, retrouve la personne et la range dans req.user (null si personne n'est connecté).
  // `res.locals` rend ces valeurs utilisables dans toutes les pages de views/.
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

  // Gardien : laisse passer les personnes connectées, envoie les autres vers la page de connexion.
  connecte(req, res, next) {
    if (req.user) return next();
    if (req.path.startsWith('/api/')) return next(erreur(401, 'Connectez-vous pour continuer.'));
    res.redirect('/connexion');
  },

  // Gardien : laisse passer les administrateurs seulement.
  admin(req, res, next) {
    if (!req.user) return res.redirect('/connexion');
    next(estAdmin(req.user) ? undefined : erreur(403, 'Cette page est réservée aux administrateurs.'));
  },
};
