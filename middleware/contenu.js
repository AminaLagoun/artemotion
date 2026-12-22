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

module.exports = { formulaire, texte, lireContenu, enregistrerImage, effacerImages, effacerMedias };
