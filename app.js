const path = require('path');
const express = require('express');
const ejs = require('ejs');
const { premierDemarrage, DOSSIER_IMAGES, DOSSIER_MEDIAS, DOSSIER_APERCUS } = require('./config/database');
const { chargerUtilisateur, memeOrigine, erreur } = require('./middleware/auth');

if (premierDemarrage) require('./config/seed')();

const app = express();
app.disable('x-powered-by');
if (process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY) || 1);

// Les vues sont des fichiers .html, avec la syntaxe EJS.
app.engine('html', ejs.renderFile);
app.set('view engine', 'html');
app.set('views', path.join(__dirname, 'views'));
// Texte sans danger pour la page, où chaque mot tout en majuscules est repéré : certaines ambiances le réduisent.
app.locals.capitales = (t) => ejs.escapeXML(t).replace(/\p{Lu}[\p{Lu}’-]*\p{Lu}/gu, '<span class="capitales">$&</span>');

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

app.use(memeOrigine);
app.use(express.urlencoded({ extended: false, limit: '50kb' }));
app.use(express.json({ limit: '10kb' }));
app.use(chargerUtilisateur);
app.use(require('./routes'));

app.use((req, res, next) => next(erreur(404, 'Cette page n’existe pas.')));

app.use((err, req, res, next) => {
  const status = err.status || 500;
  if (status >= 500) console.error(err);
  const message = err.expose ? err.message : 'Une erreur est survenue. Réessayez dans un instant.';
  res.status(status);
  if (req.path.startsWith('/api/')) return res.json({ erreur: message });
  if (!res.locals.estAdmin) return res.type('text').send(message);
  res.render('partials/erreur', { status, message });
});

module.exports = app;
