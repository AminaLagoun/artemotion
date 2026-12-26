// Médias d'un thème (image, texte, lien, vidéo, son) : ajout et suppression.
// Ce fichier utilise :
// - Theme et Media : le thème concerné et ses médias ;
// - estProprietaire, estAdmin : vérifient les droits ;
// - lireMedia : lit et contrôle le formulaire ;
// - enregistrerMedia, effacerMedias : rangent ou effacent le fichier.

const Theme = require('../models/Theme');
const Media = require('../models/Media');
const { erreur, estAdmin, estProprietaire, retourAdmin } = require('../middleware/auth');
const { lireMedia } = require('../middleware/contenu');
const { enregistrerMedia, effacerMedias } = require('../middleware/fichiers');

// Trouve le thème demandé, ou répond « introuvable ».
function chargerTheme(req) {
  const theme = Theme.find(req.params.id);
  if (!theme) throw erreur(404, 'Ce thème n’existe plus.');
  return theme;
}

// Affiche le formulaire d'ajout, avec les erreurs à corriger s'il y en a.
const formulaire = (res, theme, media, erreurs = []) =>
  res.status(erreurs.length ? 422 : 200).render('medias/create', { theme, media, erreurs });

// Actions appelées par routes/index.js.
module.exports = {
  // Formulaire vide.
  create: (req, res) => formulaire(res, chargerTheme(req), { type: 'image', titre: '', texte: '', url: '' }),

  // Enregistre le média, puis montre la page du thème à la bonne rubrique.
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

  // Supprime le média et son fichier : la personne qui l'a ajouté ou un administrateur seulement.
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
