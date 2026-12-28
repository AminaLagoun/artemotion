// Cœur du site : ce fichier assemble toutes les pièces, dans l'ordre où une demande du navigateur les traverse.
//
// Petit lexique, valable pour tout le projet :
// - require('…')       : va chercher le code d'un autre fichier ou d'une bibliothèque, pour s'en servir ici ;
// - module.exports     : ce que ce fichier prête aux autres ;
// - const / function   : donne un nom à une valeur / à une suite d'actions qu'on peut relancer ;
// - (a, b) => …        : écriture courte d'une fonction ;
// - { a, b } = objet   : sort les valeurs a et b d'un objet pour les utiliser directement ;
// - { ...objet, a: 1 } : copie un objet en changeant ou en ajoutant une valeur ;
// - req, res, next     : la demande reçue (request), la réponse à envoyer (response), « passe à l'étape suivante » ;
// - middleware         : étape intermédiaire, exécutée avant la page demandée.
//
// Ce fichier utilise :
// - path : fabrique des chemins de dossiers corrects sous Windows comme sous Linux ;
// - express : la bibliothèque qui reçoit les demandes web et y répond ;
// - ejs : remplit les pages HTML du dossier views/ avec les données ;
// - config/database : la base de données et les dossiers de fichiers ;
// - middleware/auth : reconnaît la personne connectée et protège les actions ;
// - middleware/visites : compte les pages ouvertes ;
// - controllers/adminController : la liste des rubriques de ⚙️ Gestion, affichée dans le menu.

const path = require('path');
const express = require('express');
const ejs = require('ejs');
const { premierDemarrage, DOSSIER_IMAGES, DOSSIER_MEDIAS, DOSSIER_APERCUS } = require('./config/database');
const { chargerUtilisateur, memeOrigine, erreur } = require('./middleware/auth');
const compterVisites = require('./middleware/visites');
const { RUBRIQUES } = require('./controllers/adminController');

// Tout premier lancement : la base est vide, on y met quelques thèmes et œuvres d'exemple.
if (premierDemarrage) require('./config/seed')();

// `app` est le site lui-même. Chaque app.use(…) plus bas lui ajoute une étape, dans l'ordre.
const app = express();
// N'annonce pas aux visiteurs quel logiciel fait tourner le site.
app.disable('x-powered-by');
// En ligne, le site est derrière un « proxy » (Caddy). Ce réglage permet de connaître la vraie adresse du visiteur.
if (process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY) || 1);

// Les vues sont des fichiers .html, avec la syntaxe EJS.
app.engine('html', ejs.renderFile);
app.set('view engine', 'html');
app.set('views', path.join(__dirname, 'views'));
// Texte sans danger pour la page, où chaque mot tout en majuscules est repéré : certaines ambiances le réduisent.
app.locals.capitales = (t) => ejs.escapeXML(t).replace(/\p{Lu}[\p{Lu}’-]*\p{Lu}/gu, '<span class="capitales">$&</span>');
app.locals.rubriques = RUBRIQUES;

// Consignes de sécurité envoyées au navigateur avec chaque réponse : quels contenus il a le droit de charger.
app.use((req, res, next) => {
  res.set({
    'Content-Security-Policy': [
      "default-src 'self'",
      "img-src 'self' data: blob:",
      'frame-src https://www.youtube-nocookie.com https://player.vimeo.com',
      "object-src 'none'",
      "base-uri 'none'",
      "form-action 'self'",
      "frame-ancestors 'none'",
    ].join('; '),
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'same-origin',
  });
  next();
});

// Fichiers donnés tels quels : styles, scripts et images de public/, puis les médias, Pixi et les polices.
const modules = path.join(__dirname, 'node_modules');
app.use(express.static(path.join(__dirname, 'public')));
// Un fichier envoyé ne change jamais de contenu : le navigateur peut le garder.
const CACHE = { index: false, maxAge: '30d', immutable: true };
app.use('/uploads', express.static(DOSSIER_IMAGES, CACHE));
app.use('/apercus', express.static(DOSSIER_APERCUS, CACHE));
app.use('/medias', express.static(DOSSIER_MEDIAS, {
  ...CACHE,
  setHeaders(res, fichier) {
    const ext = path.extname(fichier).toLowerCase();
    // Le lecteur PDF des navigateurs est bloqué par object-src 'none'.
    if (ext === '.pdf') res.removeHeader('Content-Security-Policy');
    // Tout ce qui n'est pas un média (HTML, tableurs…) se télécharge au lieu de s'ouvrir sur le site.
    else if (!/^\.(png|jpe?g|gif|webp|avif|mp3|m4a|wav|ogg|mp4|webm|mov)$/.test(ext)) res.attachment(path.basename(fichier));
  },
}));
app.use('/vendor/pixi', express.static(path.join(modules, 'pixi.js', 'dist')));
app.use('/vendor/police', express.static(path.join(modules, '@fontsource-variable', 'bricolage-grotesque', 'files')));
app.use('/vendor/polices', express.static(path.join(modules, '@fontsource')));

// Étapes communes à toutes les pages : refuser les autres sites, lire les formulaires, reconnaître la personne, compter la visite,
// puis laisser routes/index.js choisir la bonne page.
app.use(memeOrigine);
app.use(express.urlencoded({ extended: false, limit: '50kb' }));
app.use(express.json({ limit: '10kb' }));
app.use(chargerUtilisateur);
app.use(compterVisites);
app.use(require('./routes'));

// Aucune page n'a répondu : l'adresse n'existe pas.
app.use((req, res, next) => next(erreur(404, 'Cette page n’existe pas.')));

// Toutes les erreurs arrivent ici. Une erreur prévue montre son message ; une panne est notée dans le journal
// et la personne ne voit qu'un message général. La carte (/api/) reçoit du JSON, les pages du HTML.
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err); // la réponse est déjà partie : Express ferme la connexion
  const status = err.status || 500;
  if (status >= 500) console.error(err);
  const message = err.expose ? err.message : 'Une erreur est survenue. Réessayez dans un instant.';
  res.status(status);
  if (req.path.startsWith('/api/')) return res.json({ erreur: message });
  if (!res.locals.estAdmin) return res.type('text').send(message);
  res.render('partials/erreur', { status, message });
});

module.exports = app;
