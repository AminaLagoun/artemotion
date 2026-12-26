// Compte les pages ouvertes, pour la rubrique « Visites » de ⚙️ Gestion.
// Ce fichier utilise le modèle Visite (le compteur) et estAdmin.
const Visite = require('../models/Visite');
const { estAdmin } = require('./auth');

/**
 * Compte la page une fois la réponse envoyée, et seulement si elle s'est bien affichée.
 * On ignore les administrateurs, pour ne pas compter vos propres clics, et les programmes automatiques.
 */
module.exports = function compterVisites(req, res, next) {
  const page = req.method === 'GET' && Visite.pageDe(req.path);
  const navigateur = /^Mozilla\/(?!.*(bot|crawl|spider|facebookexternalhit))/i.test(req.headers['user-agent'] || '');
  if (page && navigateur && !estAdmin(req.user)) {
    res.on('finish', () => {
      // Une panne du compteur ne doit jamais gêner la visite.
      // 304 : page déjà connue du navigateur et inchangée, mais bien ouverte de nouveau.
      try { if ([200, 304].includes(res.statusCode)) Visite.compter(page); } catch (err) { console.error(err); }
    });
  }
  next();
};
