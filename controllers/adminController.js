const User = require('../models/User');
const Theme = require('../models/Theme');
const Post = require('../models/Post');
const Link = require('../models/Link');
const { erreur } = require('../middleware/auth');
const { texte, effacerImages } = require('../middleware/contenu');

const page = (res, erreurs = []) => res.status(erreurs.length ? 422 : 200)
  .render('admin/index', { users: User.all(), themes: Theme.all(), posts: Post.all(), erreurs });

module.exports = {
  index: (req, res) => page(res),

  creerTheme(req, res) {
    const nom = texte(req.body.nom, 24).toLowerCase();
    if (!nom) return page(res, ['Donnez un nom au thème.']);
    if (Theme.findByNom(nom)) return page(res, [`Le thème « ${nom} » existe déjà.`]);
    Theme.create({ nom });
    res.redirect('/admin');
  },

  supprimerTheme(req, res) {
    const theme = Theme.find(req.params.id);
    if (!theme) throw erreur(404, 'Ce thème n’existe plus.');
    const images = Link.imagesDe('theme', theme.id);
    Theme.delete(theme.id);
    effacerImages(images);
    res.redirect('/admin');
  },

  supprimerUser(req, res) {
    const user = User.find(req.params.id);
    if (!user) throw erreur(404, 'Ce compte n’existe plus.');
    if (user.id === req.user.id) throw erreur(422, 'Vous ne pouvez pas supprimer votre propre compte administrateur.');
    // Les traits d'autres membres accrochés à ses posts partent avec eux.
    const images = Post.all().filter((p) => p.user_id === user.id).flatMap((p) => Link.imagesDe('post', p.id));
    effacerImages([...images, ...User.delete(user.id)]);
    res.redirect('/admin');
  },

  panneauTheme(req, res) {
    const theme = Theme.find(req.params.id);
    if (!theme) throw erreur(404, 'Ce thème n’existe plus.');
    res.render('themes/_detail', { theme, oeuvres: Theme.oeuvres(theme.id) });
  },
};
