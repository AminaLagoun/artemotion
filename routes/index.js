// Table des adresses du site. Chaque ligne dit : « pour cette adresse, exécute ces fonctions, dans l'ordre ».
// - router.get    : afficher quelque chose ;
// - router.post   : envoyer un formulaire (créer, modifier, supprimer) ;
// - router.delete : supprimer, utilisé par la carte ;
// - :id           : morceau variable de l'adresse. Pour /themes/12, req.params.id vaut 12.
//
// Ce fichier utilise un contrôleur par sujet (dossier controllers/), et des gardiens placés avant lui :
// - connecte : il faut être connecté ; admin : il faut être administrateur ;
// - essais, publications, envoi : limitent le nombre d'essais et d'ajouts ;
// - formulaire, formulaireMedia, formulaireOeuvre : reçoivent les formulaires qui contiennent un fichier.

const express = require('express');
const auth = require('../controllers/authController');
const carte = require('../controllers/carteController');
const oeuvres = require('../controllers/oeuvreController');
const posts = require('../controllers/postController');
const comments = require('../controllers/commentController');
const themes = require('../controllers/themeController');
const medias = require('../controllers/mediaController');
const recherche = require('../controllers/rechercheController');
const mentions = require('../controllers/mentionsController');
const administration = require('../controllers/adminController');
const imagesDecrites = require('../controllers/imageDecriteController');
const { DOSSIER_DECRITES } = require('../config/database');
const { connecte, admin } = require('../middleware/auth');
const { essais, publications, envoi } = require('../middleware/limites');
const { formulaire, formulaireMedia, formulaireOeuvre } = require('../middleware/fichiers');

const router = express.Router();

// Carte
// Les adresses /api/… sont appelées par public/js/carte.js, pas par une personne.
router.get('/', carte.accueil);
router.get('/api/carte', carte.donnees);
router.post('/api/positions', connecte, carte.deplacer);
router.delete('/api/positions', connecte, carte.retablirPositions);
router.post('/api/traits', connecte, envoi, formulaire, carte.creerTrait);
router.delete('/api/traits/:id', connecte, carte.supprimerTrait);

// Recherche et informations
router.get('/recherche', recherche.index);
router.get('/mentions-legales', mentions.index);
router.get('/aide', (req, res) => res.render('aide'));

// Comptes
router.get('/inscription', auth.formInscription);
router.post('/inscription', essais, auth.inscription);
router.get('/connexion', auth.formConnexion);
router.post('/connexion', essais, auth.connexion);
router.post('/deconnexion', auth.deconnexion);
router.get('/compte', connecte, auth.compte);
router.post('/compte', connecte, auth.enregistrerCompte);

// Thèmes
// Dans tout ce qui suit, « panneau » est la fiche qui s'ouvre à côté de la carte.
router.get('/themes', themes.index);
router.get('/themes/:id', themes.show);
router.get('/themes/:id/panneau', themes.panneau);
router.get('/themes/:id/medias/create', connecte, medias.create);
router.post('/themes/:id/medias', connecte, envoi, formulaireMedia, medias.store);
router.post('/medias/:id/delete', connecte, medias.destroy);

// Œuvres
router.get('/oeuvres', oeuvres.index);
router.get('/oeuvres/create', connecte, oeuvres.create);
router.post('/oeuvres', connecte, envoi, formulaireOeuvre, oeuvres.store);
router.get('/oeuvres/:id', oeuvres.show);
router.get('/oeuvres/:id/panneau', oeuvres.panneau);
router.get('/oeuvres/:id/update', connecte, oeuvres.edit);
router.post('/oeuvres/:id/update', connecte, envoi, formulaireOeuvre, oeuvres.update);
router.post('/oeuvres/:id/delete', connecte, oeuvres.destroy);

// Posts
router.get('/posts', posts.index);
router.get('/posts/create', connecte, posts.create);
router.post('/posts', connecte, envoi, formulaire, posts.store);
router.get('/posts/:id', posts.show);
router.get('/posts/:id/panneau', posts.panneau);
router.get('/posts/:id/update', connecte, posts.edit);
router.post('/posts/:id/update', connecte, envoi, formulaire, posts.update);
router.post('/posts/:id/delete', connecte, posts.destroy);

// Commentaires
router.get('/comments', connecte, comments.index);
router.get('/comments/create', connecte, comments.create);
router.post('/comments', connecte, publications, comments.store);
router.get('/comments/:id/panneau', comments.panneau);
router.get('/comments/:id/update', connecte, comments.edit);
router.post('/comments/:id/update', connecte, comments.update);
router.post('/comments/:id/delete', connecte, comments.destroy);

// Administration
router.get('/admin', admin, administration.index);
router.get('/admin/visites', admin, administration.visites);
router.get('/admin/images', admin, imagesDecrites.index);
// Les fichiers passent par le gardien `admin` : personne d'autre ne peut les ouvrir, même avec l'adresse.
router.use('/admin/images/fichiers', admin, express.static(DOSSIER_DECRITES, { index: false, cacheControl: false }),
  (req, res) => res.sendStatus(404));
router.get('/admin/images/:id/update', admin, imagesDecrites.edit);
router.post('/admin/images/:id/update', admin, imagesDecrites.update);
router.post('/admin/themes', admin, administration.creerTheme);
router.get('/admin/themes/:id/update', admin, administration.modifierTheme);
router.post('/admin/themes/:id/update', admin, administration.enregistrerTheme);
router.post('/admin/themes/:id/delete', admin, administration.supprimerTheme);
router.get('/admin/liens/:id/update', admin, administration.modifierLien);
router.post('/admin/liens/:id/update', admin, administration.enregistrerLien);
router.post('/admin/traits/:id/delete', admin, administration.supprimerTrait);
router.post('/admin/relations/:a/:b/delete', admin, administration.masquerRelation);
router.post('/admin/relations/:a/:b/retablir', admin, administration.retablirRelation);
router.post('/admin/users/:id/delete', admin, administration.supprimerUser);
// Toujours en dernier : cette adresse accepte n'importe quel nom de rubrique.
router.get('/admin/:section', admin, administration.index);

module.exports = router;
