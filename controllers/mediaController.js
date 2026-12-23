const Theme = require('../models/Theme');
const Media = require('../models/Media');
const { erreur, estAdmin, estProprietaire, retourAdmin } = require('../middleware/auth');
const { lireMedia } = require('../middleware/contenu');
const { enregistrerMedia, effacerMedias } = require('../middleware/fichiers');

function chargerTheme(req) {
  const theme = Theme.find(req.params.id);
  if (!theme) throw erreur(404, 'Ce thème n’existe plus.');
  return theme;
}

const formulaire = (res, theme, media, erreurs = []) =>
  res.status(erreurs.length ? 422 : 200).render('medias/create', { theme, media, erreurs });

module.exports = {
  create: (req, res) => formulaire(res, chargerTheme(req), { type: 'image', titre: '', texte: '', url: '' }),

  store(req, res) {
    const theme = chargerTheme(req);
    const { media, fichier, erreurs } = lireMedia(req);
    if (!erreurs.length && media.type === 'video' && !Media.lecteur(media.url)) {
      erreurs.push('Indiquez l’adresse d’une vidéo YouTube ou Vimeo. Pour un autre site, choisissez « Lien ».');
    }
    if (erreurs.length) return formulaire(res, theme, media, erreurs);
    const nom = fichier ? enregistrerMedia(fichier) : '';
    Media.create({ ...media, fichier: nom, theme_id: theme.id, user_id: req.user.id });
    res.redirect(`/themes/${theme.id}#${media.type}`);
  },

  destroy(req, res) {
    const media = Media.find(req.params.id);
    if (!media) throw erreur(404, 'Ce média n’existe plus.');
    if (!estProprietaire(req.user, media) && !estAdmin(req.user)) {
      throw erreur(403, 'Vous ne pouvez supprimer que les médias que vous avez ajoutés.');
    }
    Media.delete(media.id);
    effacerMedias([media.fichier]);
    res.redirect(retourAdmin(req) || `/themes/${media.theme_id}`);
  },
};
