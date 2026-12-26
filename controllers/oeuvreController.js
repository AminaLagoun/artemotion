// Œuvres : la liste, les fiches, et leur ajout, modification et suppression.
// Ce fichier utilise :
// - Oeuvre, Theme, Comment, Link : lisent et modifient la base ;
// - estProprietaire, estAdmin : vérifient les droits ;
// - texte, urlValide, lireFichiersOeuvre : lisent et contrôlent le formulaire ;
// - enregistrerMedia, effacerMedias, effacerImages : rangent ou effacent les fichiers.

const Oeuvre = require('../models/Oeuvre');
const Theme = require('../models/Theme');
const Comment = require('../models/Comment');
const Link = require('../models/Link');
const { erreur, estAdmin, estProprietaire, retourAdmin } = require('../middleware/auth');
const { texte, urlValide, lireFichiersOeuvre } = require('../middleware/contenu');
const { enregistrerMedia, effacerImages, effacerMedias } = require('../middleware/fichiers');

// Trouve l'œuvre demandée, ou répond « introuvable ».
function charger(req) {
  const oeuvre = Oeuvre.find(req.params.id);
  if (!oeuvre) throw erreur(404, 'Cette œuvre n’existe pas ou a été supprimée.');
  return oeuvre;
}

// Même chose, et vérifie que la personne a le droit de la modifier.
function chargerModifiable(req) {
  const oeuvre = charger(req);
  if (!estProprietaire(req.user, oeuvre) && !estAdmin(req.user)) {
    throw erreur(403, 'Seule la personne qui a ajouté cette œuvre peut la modifier.');
  }
  return oeuvre;
}

/** Lit le formulaire. `actuelle` est l'œuvre modifiée : elle garde ses fichiers, sauf s'ils sont remplacés ou retirés. */
function lire(req, actuelle = { image: '', pdf: '' }) {
  const oeuvre = {
    titre: texte(req.body.titre, 200),
    auteur: texte(req.body.auteur, 200),
    edition: texte(req.body.edition, 200),
    date: texte(req.body.date, 40),
    support: texte(req.body.support, 40),
    lien: texte(req.body.lien, 1000),
    texte: texte(req.body.texte, 10000),
    image: actuelle.image,
    pdf: actuelle.pdf,
    themes: Theme.lireChoix(req.body.themes),
  };
  const { fichiers, erreurs: refus } = lireFichiersOeuvre(req);
  const erreurs = [];
  if (!oeuvre.auteur) erreurs.push('Indiquez l’auteur.');
  if (!oeuvre.titre) erreurs.push('Indiquez le titre.');
  if (!oeuvre.date) erreurs.push('Indiquez la date.');
  if (!Oeuvre.SUPPORTS.includes(oeuvre.support)) erreurs.push('Choisissez un support.');
  if (!oeuvre.themes.length) erreurs.push('Cochez au moins un thème : il relie l’œuvre à la carte.');
  if (oeuvre.lien && !urlValide(oeuvre.lien)) {
    erreurs.push('Le lien doit être une adresse complète, qui commence par https://.');
  }
  erreurs.push(...refus);
  return { oeuvre, fichiers, erreurs };
}

/** Une fois tout validé : enregistre les nouveaux fichiers, vide ceux à retirer. */
function appliquerFichiers(req, oeuvre, fichiers) {
  for (const nom of ['image', 'pdf']) {
    if (fichiers[nom]) oeuvre[nom] = enregistrerMedia(fichiers[nom]);
    else if (req.body[`retirer_${nom}`]) oeuvre[nom] = '';
  }
}

// Affiche un formulaire de views/oeuvres/, avec la liste des thèmes et des supports à proposer.
const formulaire = (res, vue, oeuvre, erreurs = []) => res.status(erreurs.length ? 422 : 200)
  .render(`oeuvres/${vue}`, { oeuvre, erreurs, themes: Theme.all(), supports: Oeuvre.SUPPORTS });

// Données d'une fiche : l'œuvre et ses commentaires.
const detail = (oeuvre) => ({ oeuvre, comments: Comment.deLOeuvre(oeuvre.id) });

// Actions appelées par routes/index.js.
module.exports = {
  // Liste, page d'une œuvre, et fiche à côté de la carte.
  index: (req, res) => res.render('oeuvres/index', { oeuvres: Oeuvre.all() }),
  show: (req, res) => res.render('oeuvres/show', { ...detail(charger(req)), carte: false }),
  panneau: (req, res) => res.render('oeuvres/_detail', { ...detail(charger(req)), carte: true }),

  // Formulaire vide.
  create: (req, res) => formulaire(res, 'create',
    { titre: '', auteur: '', edition: '', date: '', support: '', lien: '', texte: '', image: '', pdf: '', themes: [] }),

  // Enregistre une nouvelle œuvre, puis l'ouvre sur la carte.
  store(req, res) {
    const { oeuvre, fichiers, erreurs } = lire(req);
    if (erreurs.length) return formulaire(res, 'create', oeuvre, erreurs);
    appliquerFichiers(req, oeuvre, fichiers);
    const id = Oeuvre.create({ ...oeuvre, user_id: req.user.id });
    res.redirect(`/?ouvrir=oeuvre-${id}`);
  },

  // Formulaire de modification, déjà rempli. Il attend les numéros des thèmes, pas les thèmes entiers.
  edit(req, res) {
    const oeuvre = chargerModifiable(req);
    formulaire(res, 'update', { ...oeuvre, themes: oeuvre.themes.map((t) => t.id) });
  },

  // Enregistre la modification, puis efface les fichiers remplacés ou retirés.
  update(req, res) {
    const actuelle = chargerModifiable(req);
    const { id } = actuelle;
    const { oeuvre, fichiers, erreurs } = lire(req, actuelle);
    if (erreurs.length) return formulaire(res, 'update', { ...oeuvre, id }, erreurs);
    appliquerFichiers(req, oeuvre, fichiers);
    Oeuvre.update(id, oeuvre);
    effacerMedias(['image', 'pdf'].filter((nom) => actuelle[nom] !== oeuvre[nom]).map((nom) => actuelle[nom]));
    res.redirect(`/?ouvrir=oeuvre-${id}`);
  },

  // Supprime l'œuvre, ses fichiers et les images de ses traits.
  destroy(req, res) {
    const { id, image, pdf } = chargerModifiable(req);
    const images = Link.imagesDe('oeuvre', id);
    Oeuvre.delete(id);
    effacerImages(images);
    effacerMedias([image, pdf]);
    res.redirect(retourAdmin(req) || '/oeuvres');
  },
};
