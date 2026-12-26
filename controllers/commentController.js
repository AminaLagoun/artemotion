// Commentaires : les lire, en écrire, les modifier, les supprimer.
// Ce fichier utilise :
// - Comment : les commentaires eux-mêmes ; Oeuvre, Post, Theme : ce qui est commenté ;
// - Link : les traits accrochés au commentaire ;
// - estProprietaire, estAdmin : vérifient les droits ;
// - texte : nettoie ce qui a été écrit ; effacerImages : efface les images devenues inutiles.

const Comment = require('../models/Comment');
const Oeuvre = require('../models/Oeuvre');
const Post = require('../models/Post');
const Theme = require('../models/Theme');
const Link = require('../models/Link');
const { erreur, estAdmin, estProprietaire, retourAdmin } = require('../middleware/auth');
const { texte } = require('../middleware/contenu');
const { effacerImages } = require('../middleware/fichiers');

// Trouve le commentaire demandé, ou répond « introuvable ».
function charger(req) {
  const comment = Comment.find(req.params.id);
  if (!comment) throw erreur(404, 'Ce commentaire n’existe pas ou a été supprimé.');
  return comment;
}

// Même chose, et vérifie que c'est bien la personne qui l'a écrit.
function chargerLeMien(req) {
  const comment = charger(req);
  if (!estProprietaire(req.user, comment)) {
    throw erreur(403, 'Vous ne pouvez modifier que vos propres commentaires.');
  }
  return comment;
}

// Ce qui est commenté : { type, element }, ou null pour un commentaire posé librement sur la carte.
function parentDe({ post_id, oeuvre_id, theme_id }) {
  if (post_id) return { type: 'post', element: Post.find(post_id) };
  if (oeuvre_id) return { type: 'oeuvre', element: Oeuvre.find(oeuvre_id) };
  if (theme_id) {
    const theme = Theme.find(theme_id);
    return { type: 'theme', element: theme && { ...theme, titre: theme.nom } };
  }
  return null;
}

/** Retour là où l'on était : le panneau de la carte, ou la page de l'élément commenté. */
function retour(req, cle) {
  if (req.body.carte === '1' || cle.startsWith('comment-')) return `/?ouvrir=${cle}`;
  const [type, id] = cle.split('-');
  return `/${type}s/${id}`;
}

// Affiche un formulaire de views/comments/, avec les erreurs à corriger s'il y en a.
const formulaire = (res, vue, donnees, erreurs = []) =>
  res.status(erreurs.length ? 422 : 200).render(`comments/${vue}`, { erreurs, ...donnees });

// Actions appelées par routes/index.js.
module.exports = {
  // Page « Mes commentaires » : seulement ceux de la personne connectée.
  index: (req, res) => res.render('comments/index', {
    comments: Comment.all().filter((c) => estProprietaire(req.user, c)),
  }),

  // Fiche d'un commentaire, à côté de la carte.
  panneau(req, res) {
    const comment = charger(req);
    res.render('comments/_detail', { comment, parent: parentDe(comment) });
  },

  // Formulaire vide, pour un commentaire posé librement sur la carte.
  create: (req, res) => formulaire(res, 'create',
    { comment: { texte: '', post_id: '', oeuvre_id: '', theme_id: '' }, parent: null, carte: '1' }),

  // Enregistre un nouveau commentaire (« store » veut dire « ranger »).
  store(req, res) {
    const comment = {
      texte: texte(req.body.texte, 1000),
      post_id: Number(req.body.post_id) || null,
      oeuvre_id: Number(req.body.oeuvre_id) || null,
      theme_id: Number(req.body.theme_id) || null,
    };
    const cibles = [comment.post_id, comment.oeuvre_id, comment.theme_id].filter(Boolean);
    if (cibles.length > 1) throw erreur(400, 'Commentez un seul élément à la fois.');
    const parent = parentDe(comment);
    if (parent && !parent.element) throw erreur(404, 'L’élément commenté n’existe plus.');
    if (!comment.texte) {
      return formulaire(res, 'create', { comment, parent, carte: req.body.carte }, ['Écrivez votre commentaire.']);
    }
    const id = Comment.create({ ...comment, user_id: req.user.id }, parent && parent.element);
    res.redirect(retour(req, parent ? `${parent.type}-${parent.element.id}` : `comment-${id}`));
  },

  // Formulaire de modification, déjà rempli.
  edit(req, res) {
    const comment = chargerLeMien(req);
    formulaire(res, 'update', { comment, parent: parentDe(comment) });
  },

  // Enregistre la modification.
  update(req, res) {
    const ancien = chargerLeMien(req);
    const comment = { ...ancien, texte: texte(req.body.texte, 1000) };
    if (!comment.texte) {
      return formulaire(res, 'update', { comment, parent: parentDe(ancien) }, ['Écrivez votre commentaire.']);
    }
    Comment.update(ancien.id, comment.texte);
    res.redirect(`/?ouvrir=comment-${ancien.id}`);
  },

  // Supprime le commentaire : son auteur ou un administrateur seulement.
  destroy(req, res) {
    const comment = charger(req);
    if (!estProprietaire(req.user, comment) && !estAdmin(req.user)) {
      throw erreur(403, 'Vous ne pouvez supprimer que vos propres commentaires.');
    }
    const parent = parentDe(comment);
    const images = Link.imagesDe('comment', comment.id);
    Comment.delete(comment.id);
    effacerImages(images);
    res.redirect(retourAdmin(req) || (parent ? retour(req, `${parent.type}-${parent.element.id}`) : '/'));
  },
};
