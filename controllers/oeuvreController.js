const Oeuvre = require('../models/Oeuvre');
const Theme = require('../models/Theme');
const Comment = require('../models/Comment');
const Link = require('../models/Link');
const { erreur, estAdmin, estProprietaire } = require('../middleware/auth');
const { texte, effacerImages } = require('../middleware/contenu');

function charger(req) {
  const oeuvre = Oeuvre.find(req.params.id);
  if (!oeuvre) throw erreur(404, 'Cette œuvre n’existe pas ou a été supprimée.');
  return oeuvre;
}

function chargerModifiable(req) {
  const oeuvre = charger(req);
  if (!estProprietaire(req.user, oeuvre) && !estAdmin(req.user)) {
    throw erreur(403, 'Seule la personne qui a ajouté cette œuvre peut la modifier.');
  }
  return oeuvre;
}

function lire(req) {
  const existants = Theme.all().map((t) => t.id);
  const themes = [].concat(req.body.themes || []).map(Number).filter((id) => existants.includes(id));
  const oeuvre = {
    titre: texte(req.body.titre, 200),
    auteur: texte(req.body.auteur, 200),
    edition: texte(req.body.edition, 200),
    date: texte(req.body.date, 40),
    support: texte(req.body.support, 40),
    themes: [...new Set(themes)],
  };
  const erreurs = [];
  if (!oeuvre.auteur) erreurs.push('Indiquez l’auteur.');
  if (!oeuvre.titre) erreurs.push('Indiquez le titre.');
  if (!oeuvre.date) erreurs.push('Indiquez la date.');
  if (!Oeuvre.SUPPORTS.includes(oeuvre.support)) erreurs.push('Choisissez un support.');
  if (!oeuvre.themes.length) erreurs.push('Cochez au moins un thème : il relie l’œuvre à la carte.');
  return { oeuvre, erreurs };
}

const formulaire = (res, vue, oeuvre, erreurs = []) => res.status(erreurs.length ? 422 : 200)
  .render(`oeuvres/${vue}`, { oeuvre, erreurs, themes: Theme.all(), supports: Oeuvre.SUPPORTS });

const detail = (oeuvre) => ({ oeuvre, comments: Comment.deLOeuvre(oeuvre.id) });

module.exports = {
  index: (req, res) => res.render('oeuvres/index', { oeuvres: Oeuvre.all() }),
  show: (req, res) => res.render('oeuvres/show', { ...detail(charger(req)), carte: false }),
  panneau: (req, res) => res.render('oeuvres/_detail', { ...detail(charger(req)), carte: true }),

  create: (req, res) => formulaire(res, 'create',
    { titre: '', auteur: '', edition: '', date: '', support: '', themes: [] }),

  store(req, res) {
    const { oeuvre, erreurs } = lire(req);
    if (erreurs.length) return formulaire(res, 'create', oeuvre, erreurs);
    const id = Oeuvre.create({ ...oeuvre, user_id: req.user.id });
    res.redirect(`/?ouvrir=oeuvre-${id}`);
  },

  edit(req, res) {
    const oeuvre = chargerModifiable(req);
    formulaire(res, 'update', { ...oeuvre, themes: oeuvre.themes.map((t) => t.id) });
  },

  update(req, res) {
    const { id } = chargerModifiable(req);
    const { oeuvre, erreurs } = lire(req);
    if (erreurs.length) return formulaire(res, 'update', { ...oeuvre, id }, erreurs);
    Oeuvre.update(id, oeuvre);
    res.redirect(`/?ouvrir=oeuvre-${id}`);
  },

  destroy(req, res) {
    const { id } = chargerModifiable(req);
    const images = Link.imagesDe('oeuvre', id);
    Oeuvre.delete(id);
    effacerImages(images);
    res.redirect('/oeuvres');
  },
};
