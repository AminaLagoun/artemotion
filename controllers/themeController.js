const Theme = require('../models/Theme');
const Media = require('../models/Media');
const Comment = require('../models/Comment');
const Apercu = require('../models/Apercu');
const { ambianceDe } = require('../models/Ambiance');
const { erreur } = require('../middleware/auth');

const SECTIONS = [
  ['image', 'Images'], ['video', 'Vidéos'], ['son', 'Sons'],
  ['texte', 'Textes'], ['document', 'Documents'], ['lien', 'Liens'],
];

function charger(req) {
  const theme = Theme.find(req.params.id);
  if (!theme) throw erreur(404, 'Ce thème n’existe plus.');
  return theme;
}

module.exports = {
  index(req, res) {
    const groupes = new Map();
    for (const t of Theme.all()) {
      const nom = t.categorie || 'Autres thèmes';
      if (!groupes.has(nom)) groupes.set(nom, []);
      groupes.get(nom).push({ ...t, medias: Media.compter(t.id), oeuvres: Theme.oeuvres(t.id).length });
    }
    res.render('themes/index', { groupes: [...groupes] });
  },

  show(req, res) {
    const theme = charger(req);
    const medias = Media.duTheme(theme.id);
    const sections = SECTIONS
      .map(([type, nom]) => ({ type, nom, medias: medias.filter((m) => m.type === type) }))
      .filter((s) => s.medias.length);
    res.render('themes/show', {
      theme, sections, apercus: Apercu.desMedias(medias), oeuvres: Theme.oeuvres(theme.id), comments: Comment.duTheme(theme.id), carte: false,
      classe: 'page large', ambiance: ambianceDe(theme),
    });
  },

  panneau(req, res) {
    const theme = charger(req);
    res.render('themes/_detail', {
      theme, oeuvres: Theme.oeuvres(theme.id), medias: Media.compter(theme.id), dossiers: Media.dossiersDrive(theme.id),
      comments: Comment.duTheme(theme.id), carte: true, ambiance: ambianceDe(theme),
    });
  },
};
