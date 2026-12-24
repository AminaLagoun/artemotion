// Fichiers envoyés par les formulaires : réception, reconnaissance du type, enregistrement, suppression.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const { DOSSIER_IMAGES, DOSSIER_MEDIAS, DOSSIER_APERCUS } = require('../config/database');

const MO = 1024 * 1024;
const IMAGE_MAX = 5 * MO;
const FICHIER_MAX = 20 * MO; // son ou PDF

/**
 * Reçoit un formulaire avec fichiers. Un envoi refusé devient une erreur de champ (`req.erreurFichier`),
 * pas une page d'erreur.
 */
function recevoir(champs, { taille, tropLourd, echec }) {
  const lire = multer({ storage: multer.memoryStorage(), limits: { fileSize: taille, files: champs.length } })
    .fields(champs.map((name) => ({ name, maxCount: 1 })));
  return (req, res, next) => lire(req, res, (err) => {
    if (err && !(err instanceof multer.MulterError)) return next(err);
    if (err) req.erreurFichier = err.code === 'LIMIT_FILE_SIZE' ? tropLourd : echec;
    req.body = req.body || {};
    next();
  });
}

const formulaire = recevoir(['image'], {
  taille: IMAGE_MAX,
  tropLourd: 'L’image dépasse 5 Mo. Choisissez un fichier plus léger.',
  echec: 'L’image n’a pas pu être reçue. Réessayez.',
});
const formulaireMedia = recevoir(['fichier'], {
  taille: FICHIER_MAX,
  tropLourd: 'Le fichier est trop lourd : 5 Mo au plus pour une image, 20 Mo pour un son.',
  echec: 'Le fichier n’a pas pu être reçu. Réessayez.',
});
const formulaireOeuvre = recevoir(['image', 'pdf'], {
  taille: FICHIER_MAX,
  tropLourd: 'Un fichier est trop lourd : 5 Mo au plus pour une image, 20 Mo pour un PDF.',
  echec: 'Les fichiers n’ont pas pu être reçus. Réessayez.',
});

/** Fichier reçu dans un champ, ou undefined. */
const fichierRecu = (req, champ) => ((req.files || {})[champ] || [])[0];

// Le type vient des premiers octets du fichier, jamais du nom envoyé par le navigateur.
const lireOctets = (b, debut, fin) => b.toString('latin1', debut, fin);

function extensionImage(b) {
  if (b.length < 12) return null;
  if (b.readUInt32BE(0) === 0x89504e47) return '.png';
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return '.jpg';
  if (lireOctets(b, 0, 4) === 'GIF8') return '.gif';
  if (lireOctets(b, 0, 4) === 'RIFF' && lireOctets(b, 8, 12) === 'WEBP') return '.webp';
  return null;
}

function extensionSon(b) {
  if (b.length < 12) return null;
  if (lireOctets(b, 0, 4) === 'RIFF' && lireOctets(b, 8, 12) === 'WAVE') return '.wav';
  if (lireOctets(b, 0, 4) === 'OggS') return '.ogg';
  if (lireOctets(b, 4, 8) === 'ftyp' && /^(M4A|M4B|mp4|iso|dash)/.test(lireOctets(b, 8, 12))) return '.m4a';
  // MP3 : étiquette ID3, ou début de trame MPEG.
  const trameMpeg = b[0] === 0xff && (b[1] & 0xe0) === 0xe0 && (b[1] & 0x06) !== 0;
  return lireOctets(b, 0, 3) === 'ID3' || trameMpeg ? '.mp3' : null;
}

const extensionPdf = (b) => (b.subarray(0, 1024).includes('%PDF-') ? '.pdf' : null);

const TYPES = {
  image: { extension: extensionImage, absent: 'Choisissez une image.', refus: 'Choisissez une image PNG, JPEG, GIF ou WebP.' },
  son: { extension: extensionSon, absent: 'Choisissez un son.', refus: 'Choisissez un son MP3, M4A, WAV ou OGG.' },
  pdf: { extension: extensionPdf, absent: 'Choisissez un PDF.', refus: 'Ce fichier n’est pas un PDF.' },
};

/** Contrôle un fichier reçu. Renvoie { fichier: { buffer, ext } } ou { erreur }. */
function controler(type, recu) {
  const { extension, absent, refus } = TYPES[type];
  if (!recu) return { erreur: absent };
  if (type === 'image' && recu.size > IMAGE_MAX) return { erreur: 'L’image dépasse 5 Mo. Choisissez un fichier plus léger.' };
  const ext = extension(recu.buffer);
  return ext ? { fichier: { buffer: recu.buffer, ext } } : { erreur: refus };
}

/** Écrit un fichier contrôlé, sous un nom tiré au hasard. À appeler une fois tout le formulaire validé. */
function enregistrer(dossier, { buffer, ext }) {
  const nom = crypto.randomUUID() + ext;
  fs.writeFileSync(path.join(dossier, nom), buffer);
  return nom;
}

function effacer(dossier, noms) {
  for (const nom of noms.filter(Boolean)) {
    fs.rmSync(path.join(dossier, path.basename(nom)), { force: true });
  }
}

module.exports = {
  extensionImage,
  formulaire,
  formulaireMedia,
  formulaireOeuvre,
  fichierRecu,
  controler,
  enregistrerImage: (fichier) => enregistrer(DOSSIER_IMAGES, fichier),
  enregistrerMedia: (fichier) => enregistrer(DOSSIER_MEDIAS, fichier),
  effacerImages: (noms) => effacer(DOSSIER_IMAGES, noms),
  effacerMedias(noms) {
    effacer(DOSSIER_MEDIAS, noms);
    // L'aperçu d'un PDF disparaît avec lui.
    effacer(DOSSIER_APERCUS, noms.filter((n) => /\.pdf$/i.test(n)).map((n) => `pdf-${path.basename(n, path.extname(n))}.jpg`));
  },
};
