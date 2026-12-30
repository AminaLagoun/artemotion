// Thèmes : la liste, la page complète d'un thème, et sa fiche à côté de la carte.
// Ce fichier utilise :
// - Theme, Media, Comment : le thème, ses médias et ses commentaires ;
// - Apercu : les vignettes des images, les aperçus des PDF et des liens ;
// - ambianceDe, finDe : le style de la fiche (fond et police) et le dessin du bas ;
// - erreur : répond « introuvable ».

const Theme = require('../models/Theme');
const Media = require('../models/Media');
const Comment = require('../models/Comment');
const Apercu = require('../models/Apercu');
const { ambianceDe, finDe } = require('../models/Ambiance');
const { erreur } = require('../middleware/auth');

// Rubriques de la page d'un thème, dans l'ordre d'affichage.
const SECTIONS = [
  ['image', 'Images'], ['video', 'Vidéos'], ['son', 'Sons'],
  ['texte', 'Textes'], ['document', 'Documents'], ['lien', 'Liens'],
];

// Images montrées dans le carrousel de la fiche. Les autres sont sur la page du thème.
const IMAGES_FICHE = 12;

// Trouve le thème demandé, ou répond « introuvable ».
function charger(req) {
  const theme = Theme.find(req.params.id);
  if (!theme) throw erreur(404, 'Ce thème n’existe plus.');
  return theme;
}

// Actions appelées par routes/index.js.
module.exports = {
  // Liste de tous les thèmes, regroupés par catégorie.
  index(req, res) {
    const groupes = new Map();
    for (const t of Theme.all()) {
      const nom = t.categorie || 'Autres thèmes';
      if (!groupes.has(nom)) groupes.set(nom, []);
      groupes.get(nom).push({ ...t, medias: Media.compter(t.id), oeuvres: Theme.oeuvres(t.id).length });
    }
    res.render('themes/index', { groupes: [...groupes] });
  },

  // Page complète d'un thème. Les rubriques sans média ne sont pas affichées.
  show(req, res) {
    const theme = charger(req);
    const medias = Media.duTheme(theme.id);
    const sections = SECTIONS
      .map(([type, nom]) => ({ type, nom, medias: medias.filter((m) => m.type === type) }))
      .filter((s) => s.medias.length);
    res.render('themes/show', {
      theme, sections, apercus: Apercu.desMedias(medias), oeuvres: Theme.oeuvres(theme.id),
      comments: Comment.duTheme(theme.id), carte: false,
      classe: 'page large', ambiance: ambianceDe(theme), fin: finDe(theme),
    });
  },

  // Fiche courte d'un thème, à côté de la carte.
  panneau(req, res) {
    const theme = charger(req);
    const { images, nombreImages } = Media.images(theme.id, IMAGES_FICHE);
    res.render('themes/_detail', {
      theme, oeuvres: Theme.oeuvres(theme.id), medias: Media.compter(theme.id), dossiers: Media.dossiersDrive(theme.id),
      images: images.map((m) => ({ ...m, vignette: Apercu.adresseVignette(m.fichier) })), nombreImages,
      comments: Comment.duTheme(theme.id), carte: true, ambiance: ambianceDe(theme), fin: finDe(theme),
    });
  },
};
