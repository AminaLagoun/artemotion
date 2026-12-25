const Post = require('../models/Post');
const Theme = require('../models/Theme');
const Comment = require('../models/Comment');
const Link = require('../models/Link');
const { erreur, estAdmin, estProprietaire, retourAdmin } = require('../middleware/auth');
const { texte, lireContenu, imageAGarder } = require('../middleware/contenu');
const { effacerImages } = require('../middleware/fichiers');

const TYPES = ['texte', 'lien', 'image'];

function charger(req) {
  const post = Post.find(req.params.id);
  if (!post) throw erreur(404, 'Ce post n’existe pas ou a été supprimé.');
  return post;
}

function chargerLeMien(req) {
  const post = charger(req);
  if (!estProprietaire(req.user, post)) throw erreur(403, 'Vous ne pouvez modifier que vos propres posts.');
  return post;
}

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

const formulaire = (res, vue, post, erreurs = []) =>
  res.status(erreurs.length ? 422 : 200).render(`posts/${vue}`, {
    post, erreurs, themes: Theme.all(), min: Post.THEMES_MIN, max: Post.THEMES_MAX,
  });

const detail = (post) => ({ post, comments: Comment.duPost(post.id) });

module.exports = {
  index: (req, res) => res.render('posts/index', { posts: Post.all() }),
  show: (req, res) => res.render('posts/show', { ...detail(charger(req)), carte: false }),
  panneau: (req, res) => res.render('posts/_detail', { ...detail(charger(req)), carte: true }),

  create: (req, res) => formulaire(res, 'create', { titre: '', type: 'texte', texte: '', url: '', image: '', themes: [] }),

  store(req, res) {
    const { post, fichier, erreurs } = lire(req);
    if (erreurs.length) return formulaire(res, 'create', post, erreurs);
    const id = Post.create({ ...post, image: imageAGarder(post, fichier), user_id: req.user.id });
    res.redirect(`/?ouvrir=post-${id}`);
  },

  edit(req, res) {
    const post = chargerLeMien(req);
    formulaire(res, 'update', { ...post, themes: post.themes.map((t) => t.id) });
  },

  update(req, res) {
    const ancien = chargerLeMien(req);
    const { post, fichier, erreurs } = lire(req, ancien.image);
    if (erreurs.length) return formulaire(res, 'update', { ...post, id: ancien.id }, erreurs);
    const image = imageAGarder(post, fichier);
    Post.update(ancien.id, { ...post, image });
    if (image !== ancien.image) effacerImages([ancien.image]);
    res.redirect(`/?ouvrir=post-${ancien.id}`);
  },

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
