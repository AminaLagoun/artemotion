// Vignettes des images, et aperçus des PDF et des liens, fabriqués à l'avance par scripts/apercus.js dans data/apercus/.
// Ce fichier utilise fs et path pour lire la liste des aperçus, rangée dans index.json.
const fs = require('fs');
const path = require('path');
const { DOSSIER_APERCUS } = require('../config/database');

// `lu` garde en mémoire la dernière lecture, pour ne pas rouvrir le fichier à chaque page.
const INDEX = path.join(DOSSIER_APERCUS, 'index.json');
let lu = { date: -1, index: { pdf: {}, liens: {} } };

/** Contenu de index.json, relu seulement quand le fichier a changé. */
function index() {
  const { mtimeMs: date } = fs.statSync(INDEX, { throwIfNoEntry: false }) || { mtimeMs: 0 };
  if (date !== lu.date) lu = { date, index: date ? JSON.parse(fs.readFileSync(INDEX, 'utf8')) : { pdf: {}, liens: {} } };
  return lu.index;
}

/** Une même page peut avoir plusieurs adresses : pour un dossier Google Drive, seul son identifiant compte. */
function cleLien(url) {
  const [, dossier] = /^https:\/\/drive\.google\.com\/drive\/(?:u\/\d+\/)?(?:mobile\/)?folders\/([\w-]+)/.exec(url) || [];
  return dossier ? `drive:${dossier}` : url;
}

/** Adresse d'une image en petit ; l'image entière si sa vignette n'est pas encore fabriquée. */
function adresseVignette(fichier) {
  const nom = (index().images || {})[fichier];
  return nom ? `/apercus/${nom}` : `/medias/${fichier}`;
}

// Vrai si ce média est un document PDF.
const estPdf = (m) => m.type === 'document' && /\.pdf$/i.test(m.fichier);

/** Aperçus à montrer pour ces médias, chacun une seule fois. Ceux qui n'en ont pas sont ignorés. */
function desMedias(medias) {
  const { pdf, liens } = index();
  const vus = new Map();
  for (const m of medias) {
    if (estPdf(m) && pdf[m.fichier]) {
      vus.set(m.fichier, { adresse: `/medias/${m.fichier}`, titre: m.titre || 'Document', source: 'PDF', images: [pdf[m.fichier]] });
    } else if (m.type === 'lien' && !m.fichier) {
      const cle = cleLien(m.url);
      const a = liens[cle];
      if (a && !vus.has(cle)) vus.set(cle, { adresse: m.url, titre: a.titre || m.titre || m.url, source: a.source, images: a.images });
    }
  }
  return [...vus.values()];
}

module.exports = { INDEX, index, cleLien, estPdf, desMedias, adresseVignette };
