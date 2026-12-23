const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const { DOSSIER_IMAGES, DOSSIER_MEDIAS } = require('../config/database');

const TAILLE_MAX = 5 * 1024 * 1024;
const recevoir = multer({ storage: multer.memoryStorage(), limits: { fileSize: TAILLE_MAX, files: 1 } })
  .single('image');

/** Reçoit le formulaire ; un envoi refusé devient une erreur de champ, pas une page d'erreur. */
function formulaire(req, res, next) {
  recevoir(req, res, (err) => {
    if (err && !(err instanceof multer.MulterError)) return next(err);
    if (err) {
      req.erreurImage = err.code === 'LIMIT_FILE_SIZE'
        ? 'L’image dépasse 5 Mo. Choisissez un fichier plus léger.'
        : 'L’image n’a pas pu être reçue. Réessayez.';
    }
    req.body = req.body || {};
    next();
  });
}

/** Le type vient des premiers octets du fichier, jamais du nom envoyé par le navigateur. */
function extension(b) {
  if (b.length < 12) return null;
  if (b.readUInt32BE(0) === 0x89504e47) return '.png';
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return '.jpg';
  if (b.toString('latin1', 0, 4) === 'GIF8') return '.gif';
  if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return '.webp';
  return null;
}

const TAILLE_SON = 20 * 1024 * 1024;
const recevoirMedia = multer({ storage: multer.memoryStorage(), limits: { fileSize: TAILLE_SON, files: 1 } })
  .single('fichier');

function formulaireMedia(req, res, next) {
  recevoirMedia(req, res, (err) => {
    if (err && !(err instanceof multer.MulterError)) return next(err);
    if (err) {
      req.erreurFichier = err.code === 'LIMIT_FILE_SIZE'
        ? 'Le fichier est trop lourd : 5 Mo au plus pour une image, 20 Mo pour un son.'
        : 'Le fichier n’a pas pu être reçu. Réessayez.';
    }
    req.body = req.body || {};
    next();
  });
}

// Œuvre : une image et un PDF, tous deux facultatifs.
const recevoirOeuvre = multer({ storage: multer.memoryStorage(), limits: { fileSize: TAILLE_SON, files: 2 } })
  .fields([{ name: 'image', maxCount: 1 }, { name: 'pdf', maxCount: 1 }]);

function formulaireOeuvre(req, res, next) {
  recevoirOeuvre(req, res, (err) => {
    if (err && !(err instanceof multer.MulterError)) return next(err);
    if (err) {
      req.erreurFichier = err.code === 'LIMIT_FILE_SIZE'
        ? 'Un fichier est trop lourd : 5 Mo au plus pour une image, 20 Mo pour un PDF.'
        : 'Les fichiers n’ont pas pu être reçus. Réessayez.';
    }
    req.body = req.body || {};
    next();
  });
}

/** Valide les fichiers d'une œuvre. Renvoie { image, pdf } : null, ou { buffer, ext } à enregistrer. */
function lireFichiersOeuvre(req) {
  const recu = (nom) => ((req.files || {})[nom] || [])[0];
  const [image, pdf] = [recu('image'), recu('pdf')];
  const erreurs = req.erreurFichier ? [req.erreurFichier] : [];
  const ext = image && extension(image.buffer);
  if (image && image.size > TAILLE_MAX) erreurs.push('L’image dépasse 5 Mo. Choisissez un fichier plus léger.');
  else if (image && !ext) erreurs.push('Choisissez une image PNG, JPEG, GIF ou WebP.');
  if (pdf && !pdf.buffer.subarray(0, 1024).includes('%PDF-')) erreurs.push('Ce fichier n’est pas un PDF.');
  return {
    fichiers: { image: image ? { buffer: image.buffer, ext } : null, pdf: pdf ? { buffer: pdf.buffer, ext: '.pdf' } : null },
    erreurs,
  };
}

function enregistrerFichier({ buffer, ext }) {
  const nom = crypto.randomUUID() + ext;
  fs.writeFileSync(path.join(DOSSIER_MEDIAS, nom), buffer);
  return nom;
}

function extensionSon(b) {
  if (b.length < 12) return null;
  const lire = (debut, fin) => b.toString('latin1', debut, fin);
  if (lire(0, 4) === 'RIFF' && lire(8, 12) === 'WAVE') return '.wav';
  if (lire(0, 4) === 'OggS') return '.ogg';
  if (lire(4, 8) === 'ftyp' && /^(M4A|M4B|mp4|iso|dash)/.test(lire(8, 12))) return '.m4a';
  // MP3 : étiquette ID3, ou début de trame MPEG.
  if (lire(0, 3) === 'ID3' || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0 && (b[1] & 0x06) !== 0)) return '.mp3';
  return null;
}

function texte(valeur, max) {
  return (typeof valeur === 'string' ? valeur : '').trim().slice(0, max);
}

function urlValide(valeur) {
  try {
    return ['http:', 'https:'].includes(new URL(valeur).protocol);
  } catch {
    return false;
  }
}

/** Valide un contenu « texte, lien ou image », commun aux posts et aux traits. */
function lireContenu(req, { types, imageActuelle = '' }) {
  const contenu = {
    type: texte(req.body.type, 10),
    texte: texte(req.body.texte, 2000),
    url: texte(req.body.url, 1000),
    image: imageActuelle,
  };
  const erreurs = [];
  if (!types.includes(contenu.type)) erreurs.push('Choisissez un type de contenu.');
  if (contenu.type === 'texte' && !contenu.texte) erreurs.push('Écrivez un texte.');
  if (contenu.type === 'lien' && !urlValide(contenu.url)) {
    erreurs.push('Indiquez une adresse complète, qui commence par https://.');
  }
  if (contenu.type === 'image') {
    if (req.erreurImage) erreurs.push(req.erreurImage);
    else if (req.file && !extension(req.file.buffer)) erreurs.push('Choisissez une image PNG, JPEG, GIF ou WebP.');
    else if (!req.file && !imageActuelle) erreurs.push('Choisissez une image.');
  }
  if (contenu.type !== 'lien') contenu.url = '';
  if (contenu.type === 'aucun') contenu.texte = '';
  return { contenu, erreurs };
}

/** Valide un média ajouté à un thème : image, texte, lien, vidéo ou son. */
function lireMedia(req) {
  const media = {
    type: texte(req.body.type, 10), titre: texte(req.body.titre, 200),
    texte: texte(req.body.texte, 10000), url: texte(req.body.url, 1000),
  };
  const erreurs = [];
  let ext = null;
  if (!['image', 'texte', 'lien', 'video', 'son'].includes(media.type)) erreurs.push('Choisissez un type de contenu.');
  if (media.type === 'texte' && !media.texte) erreurs.push('Écrivez un texte.');
  if (['lien', 'video'].includes(media.type) && !urlValide(media.url)) {
    erreurs.push('Indiquez une adresse complète, qui commence par https://.');
  }
  if (['image', 'son'].includes(media.type)) {
    const image = media.type === 'image';
    if (req.erreurFichier) erreurs.push(req.erreurFichier);
    else if (!req.file) erreurs.push(image ? 'Choisissez une image.' : 'Choisissez un son.');
    else if (image && req.file.size > TAILLE_MAX) erreurs.push('L’image dépasse 5 Mo. Choisissez un fichier plus léger.');
    else {
      ext = image ? extension(req.file.buffer) : extensionSon(req.file.buffer);
      if (!ext) erreurs.push(image ? 'Choisissez une image PNG, JPEG, GIF ou WebP.' : 'Choisissez un son MP3, M4A, WAV ou OGG.');
    }
  }
  if (!['lien', 'video'].includes(media.type)) media.url = '';
  if (!['texte', 'lien'].includes(media.type)) media.texte = '';
  return { media, extension: ext, erreurs };
}

/** Enregistre le fichier d'un média validé. Renvoie son nom, vide s'il n'y a pas de fichier. */
function enregistrerMedia(req, ext) {
  if (!ext) return '';
  const nom = crypto.randomUUID() + ext;
  fs.writeFileSync(path.join(DOSSIER_MEDIAS, nom), req.file.buffer);
  return nom;
}

/** À appeler une fois tout le formulaire validé. Renvoie le nom de l'image à conserver. */
function enregistrerImage(req, contenu) {
  if (contenu.type !== 'image') return '';
  if (!req.file) return contenu.image;
  const nom = crypto.randomUUID() + extension(req.file.buffer);
  fs.writeFileSync(path.join(DOSSIER_IMAGES, nom), req.file.buffer);
  return nom;
}

function effacer(dossier, noms) {
  for (const nom of noms.filter(Boolean)) {
    fs.rmSync(path.join(dossier, path.basename(nom)), { force: true });
  }
}

const effacerImages = (noms) => effacer(DOSSIER_IMAGES, noms);
const effacerMedias = (noms) => effacer(DOSSIER_MEDIAS, noms);

module.exports = {
  formulaire, formulaireMedia, formulaireOeuvre, lireFichiersOeuvre, enregistrerFichier, urlValide, texte, lireContenu, lireMedia, enregistrerImage, enregistrerMedia, effacerImages, effacerMedias,
};
