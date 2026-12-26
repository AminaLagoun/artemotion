// Posts : la liste, les fiches, et leur publication, modification et suppression.
// Un post contient un titre et un texte, un lien ou une image. Il est relié à 2, 3 ou 4 thèmes.
//
// Un contrôleur reçoit la demande du navigateur (req), appelle les modèles, puis envoie une réponse (res).
// Ce fichier utilise :
// - Post : lit et modifie les posts dans la base ;
// - Theme : donne la liste des thèmes et vérifie ceux qui sont cochés ;
// - Comment : les commentaires écrits sous un post ;
// - Link : les traits accrochés à un post, sur la carte ;
// - erreur : signale un problème ; estAdmin, estProprietaire : vérifient les droits ;
// - retourAdmin : ramène à la page de gestion quand la suppression vient de là ;
// - texte : nettoie un champ ; lireContenu : lit le texte, le lien ou l'image ; imageAGarder : enregistre l'image ;
// - effacerImages : efface du disque les images devenues inutiles.

const Post = require('../models/Post');
const Theme = require('../models/Theme');
const Comment = require('../models/Comment');
const Link = require('../models/Link');
const { erreur, estAdmin, estProprietaire, retourAdmin } = require('../middleware/auth');
const { texte, lireContenu, imageAGarder } = require('../middleware/contenu');
const { effacerImages } = require('../middleware/fichiers');

// Contenus possibles d'un post.
const TYPES = ['texte', 'lien', 'image'];

// Trouve le post dont le numéro est dans l'adresse, ou répond « introuvable ».
function charger(req) {
  const post = Post.find(req.params.id);
  if (!post) throw erreur(404, 'Ce post n’existe pas ou a été supprimé.');
  return post;
}

// Même chose, et vérifie que c'est bien la personne qui l'a publié.
function chargerLeMien(req) {
  const post = charger(req);
  if (!estProprietaire(req.user, post)) throw erreur(403, 'Vous ne pouvez modifier que vos propres posts.');
  return post;
}

// Lit le formulaire. Renvoie `post` (ce qui a été écrit), `fichier` (la nouvelle image, s'il y en a une)
// et `erreurs` (ce qu'il faut corriger). `imageActuelle` est l'image déjà enregistrée, lors d'une modification.
function lire(req, imageActuelle) {
  const { contenu, fichier, erreurs } = lireContenu(req, { types: TYPES, imageActuelle });
  const post = { ...contenu, titre: texte(req.body.titre, 200), themes: Theme.lireChoix(req.body.themes) };
  if (!post.titre) erreurs.unshift('Donnez un titre à votre post.');
  const { THEMES_MIN: min, THEMES_MAX: max } = Post;
  if (post.themes.length < min || post.themes.length > max) {
    erreurs.push(`Reliez votre post à ${min} thèmes au moins et ${max} au plus.`);
  }
  return { post, fichier, erreurs };
}

// Affiche un formulaire de views/posts/, avec les erreurs à corriger s'il y en a.
// Le numéro 422 veut dire « formulaire à corriger », 200 « tout va bien ».
const formulaire = (res, vue, post, erreurs = []) =>
  res.status(erreurs.length ? 422 : 200).render(`posts/${vue}`, {
    post, erreurs, themes: Theme.all(), min: Post.THEMES_MIN, max: Post.THEMES_MAX,
  });

// Données d'une fiche : le post et ses commentaires.
const detail = (post) => ({ post, comments: Comment.duPost(post.id) });

// Actions appelées par routes/index.js.
module.exports = {
  // Liste, page d'un post, et fiche à côté de la carte.
  index: (req, res) => res.render('posts/index', { posts: Post.all() }),
  show: (req, res) => res.render('posts/show', { ...detail(charger(req)), carte: false }),
  panneau: (req, res) => res.render('posts/_detail', { ...detail(charger(req)), carte: true }),

  // Formulaire vide.
  create: (req, res) => formulaire(res, 'create', { titre: '', type: 'texte', texte: '', url: '', image: '', themes: [] }),

  // Publie un nouveau post (« store » veut dire « ranger »), puis l'ouvre sur la carte.
  store(req, res) {
    const { post, fichier, erreurs } = lire(req);
    if (erreurs.length) return formulaire(res, 'create', post, erreurs);
    const id = Post.create({ ...post, image: imageAGarder(post, fichier), user_id: req.user.id });
    res.redirect(`/?ouvrir=post-${id}`);
  },

  // Formulaire de modification, déjà rempli. Il attend les numéros des thèmes, pas les thèmes entiers.
  edit(req, res) {
    const post = chargerLeMien(req);
    formulaire(res, 'update', { ...post, themes: post.themes.map((t) => t.id) });
  },

  // Enregistre la modification. L'ancienne image est effacée si elle a été remplacée ou retirée.
  update(req, res) {
    const ancien = chargerLeMien(req);
    const { post, fichier, erreurs } = lire(req, ancien.image);
    if (erreurs.length) return formulaire(res, 'update', { ...post, id: ancien.id }, erreurs);
    const image = imageAGarder(post, fichier);
    Post.update(ancien.id, { ...post, image });
    if (image !== ancien.image) effacerImages([ancien.image]);
    res.redirect(`/?ouvrir=post-${ancien.id}`);
  },

  // Supprime le post : son auteur ou un administrateur seulement. Ses commentaires et ses traits partent avec lui.
  destroy(req, res) {
    const post = charger(req);
    if (!estProprietaire(req.user, post) && !estAdmin(req.user)) {
      throw erreur(403, 'Vous ne pouvez supprimer que vos propres posts.');
    }
    const images = [post.image, ...Link.imagesDe('post', post.id)];
    Post.delete(post.id);
    effacerImages(images);
    res.redirect(retourAdmin(req) || '/posts');
  },
};
