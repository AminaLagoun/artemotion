// Freins contre les abus : essais de mots de passe, publications en masse, disque plein.
// Ce fichier utilise fs (place libre sur le disque) et express-rate-limit (compte les demandes de chacun).
const fs = require('fs');
const rateLimit = require('express-rate-limit');
const { DOSSIER } = require('../config/database');
const { erreur, estAdmin } = require('./auth');

const MINUTE = 60 * 1000;
const PLACE_MIN = 2 * 1024 ** 3; // 2 Go gardés libres pour la base et le système

// Fabrique un frein : au-delà de la limite, la personne reçoit l'erreur 429 (« trop de demandes ») avec ce message.
const limiter = (reglages, message) => rateLimit({
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res, next) => next(erreur(429, message)),
  ...reglages,
});

/** Connexion et inscription, par adresse IP. */
const essais = limiter({ windowMs: 15 * MINUTE, limit: 30 }, 'Trop de tentatives. Réessayez dans 15 minutes.');

/** Ajouts d'un membre. À placer après `connecte`. */
const publications = limiter({
  windowMs: 60 * MINUTE,
  limit: 60,
  keyGenerator: (req) => `membre-${req.user.id}`,
  skip: (req) => estAdmin(req.user),
}, 'Vous avez beaucoup publié en peu de temps. Réessayez dans une heure.');

/** Refuse les fichiers quand le disque est presque plein. */
function placeDisponible(req, res, next) {
  const { bavail, bsize } = fs.statfsSync(DOSSIER);
  next(bavail * bsize < PLACE_MIN ? erreur(507, 'Le site n’a plus de place pour de nouveaux fichiers.') : undefined);
}

module.exports = { essais, publications, envoi: [publications, placeDisponible] };
