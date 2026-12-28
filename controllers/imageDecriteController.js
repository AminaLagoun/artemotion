// Page « Images décrites » de ⚙️ Gestion : parcourir, chercher et corriger les descriptions.
// Ce fichier utilise ImageDecrite (les descriptions), erreur (répond « introuvable ») et texte (nettoie ce qui a été écrit).
const ImageDecrite = require('../models/ImageDecrite');
const { erreur } = require('../middleware/auth');
const { texte } = require('../middleware/contenu');

const PAR_PAGE = 24;

// Trouve l'image demandée, ou répond « introuvable ».
function charger(req) {
  const image = ImageDecrite.find(req.params.id);
  if (!image) throw erreur(404, 'Cette image n’existe plus.');
  return image;
}

// Affiche le formulaire de correction, avec les erreurs s'il y en a.
const formulaire = (res, image, erreurs = []) =>
  res.status(erreurs.length ? 422 : 200).render('admin/image', { image, erreurs, champs: ImageDecrite.CHAMPS });

// Actions appelées par routes/index.js.
module.exports = {
  // Liste des images, 24 par page, selon les mots cherchés et le dossier choisi.
  index(req, res) {
    const q = texte(req.query.mots, 100);
    const dossier = texte(req.query.dossier, 200);
    const { images: toutes, synonymes } = ImageDecrite.chercher(q, dossier);
    const pages = Math.max(1, Math.ceil(toutes.length / PAR_PAGE));
    const page = Math.min(pages, Math.max(1, parseInt(req.query.page, 10) || 1));
    res.render('admin/images', {
      mots: q, synonymes, dossier, dossiers: ImageDecrite.dossiers(), total: toutes.length, page, pages, champs: ImageDecrite.CHAMPS.slice(1),
      images: toutes.slice((page - 1) * PAR_PAGE, page * PAR_PAGE).map((i) => ({ ...i, titre: ImageDecrite.titre(i) })),
      adresse: (n) => `/admin/images?${new URLSearchParams({ mots: q, dossier, page: n })}`,
    });
  },

  edit: (req, res) => formulaire(res, charger(req)),

  // Enregistre une correction, puis revient au dossier de l'image.
  update(req, res) {
    const image = { ...charger(req) };
    for (const [champ] of ImageDecrite.CHAMPS) image[champ] = texte(req.body[champ], 300);
    if (!image.sujet) return formulaire(res, image, ['Indiquez le sujet de l’image.']);
    ImageDecrite.corriger(image.id, image);
    res.redirect(`/admin/images?${new URLSearchParams({ mots: image.nom, dossier: image.dossier })}`);
  },
};
