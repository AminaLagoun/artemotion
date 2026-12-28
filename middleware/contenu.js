// Lecture et validation des champs communs à plusieurs formulaires.
// Ce fichier utilise middleware/fichiers.js, pour contrôler et enregistrer les fichiers envoyés.
// Les fonctions « lire… » renvoient ce qui a été compris, et la liste `erreurs` des points à corriger.
const { fichierRecu, controler, enregistrerImage } = require('./fichiers');

const ADRESSE_INVALIDE = 'Indiquez une adresse complète, qui commence par https://.';

// Nettoie un texte reçu : retire les espaces au début et à la fin, et coupe ce qui dépasse `max` caractères.
function texte(valeur, max) {
  return (typeof valeur === 'string' ? valeur : '').trim().slice(0, max);
}

// Vrai si la valeur est une adresse web complète, en http ou https.
function urlValide(valeur) {
  try {
    return ['http:', 'https:'].includes(new URL(valeur).protocol);
  } catch {
    return false;
  }
}

/** Garde une page d'une longue liste. `demande` est le numéro reçu dans l'adresse, ramené entre 1 et la dernière page. */
function paginer(liste, demande, parPage) {
  const pages = Math.max(1, Math.ceil(liste.length / parPage));
  const page = Math.min(pages, Math.max(1, parseInt(demande, 10) || 1));
  return { page, pages, lignes: liste.slice((page - 1) * parPage, page * parPage) };
}

/** Contrôle le fichier d'un champ obligatoire. Renvoie { fichier } ou { erreur }. */
function lireFichier(req, type, champ) {
  return req.erreurFichier ? { erreur: req.erreurFichier } : controler(type, fichierRecu(req, champ));
}

/** Contenu « texte, lien ou image » des posts et des traits. `fichier` est la nouvelle image à enregistrer. */
function lireContenu(req, { types, imageActuelle = '' }) {
  const type = texte(req.body.type, 10);
  const contenu = {
    type,
    texte: type === 'aucun' ? '' : texte(req.body.texte, 2000),
    url: type === 'lien' ? texte(req.body.url, 1000) : '',
    image: imageActuelle,
  };
  const erreurs = [];
  if (!types.includes(type)) erreurs.push('Choisissez un type de contenu.');
  if (type === 'texte' && !contenu.texte) erreurs.push('Écrivez un texte.');
  if (type === 'lien' && !urlValide(contenu.url)) erreurs.push(ADRESSE_INVALIDE);

  const gardeImage = imageActuelle && !req.erreurFichier && !fichierRecu(req, 'image');
  const { fichier = null, erreur } = type === 'image' && !gardeImage ? lireFichier(req, 'image', 'image') : {};
  if (erreur) erreurs.push(erreur);
  return { contenu, fichier, erreurs };
}

/** À appeler une fois tout le formulaire validé. Renvoie le nom de l'image à garder avec un post ou un trait. */
function imageAGarder({ type, image }, fichier) {
  if (type !== 'image') return '';
  return fichier ? enregistrerImage(fichier) : image;
}

/** Média ajouté à un thème : image, texte, lien, vidéo ou son. */
function lireMedia(req) {
  const type = texte(req.body.type, 10);
  const enLigne = ['lien', 'video'].includes(type);
  const media = {
    type,
    titre: texte(req.body.titre, 200),
    texte: ['texte', 'lien'].includes(type) ? texte(req.body.texte, 10000) : '',
    url: enLigne ? texte(req.body.url, 1000) : '',
  };
  const erreurs = [];
  if (!['image', 'texte', 'lien', 'video', 'son'].includes(type)) erreurs.push('Choisissez un type de contenu.');
  if (type === 'texte' && !media.texte) erreurs.push('Écrivez un texte.');
  if (enLigne && !urlValide(media.url)) erreurs.push(ADRESSE_INVALIDE);
  const { fichier = null, erreur } = ['image', 'son'].includes(type) ? lireFichier(req, type, 'fichier') : {};
  if (erreur) erreurs.push(erreur);
  return { media, fichier, erreurs };
}

/** Image et PDF d'une œuvre, tous deux facultatifs. Renvoie { fichiers: { image?, pdf? }, erreurs }. */
function lireFichiersOeuvre(req) {
  if (req.erreurFichier) return { fichiers: {}, erreurs: [req.erreurFichier] };
  const fichiers = {};
  const erreurs = [];
  for (const type of ['image', 'pdf']) {
    const recu = fichierRecu(req, type);
    if (!recu) continue;
    const { fichier, erreur } = controler(type, recu);
    if (erreur) erreurs.push(erreur); else fichiers[type] = fichier;
  }
  return { fichiers, erreurs };
}

module.exports = { ADRESSE_INVALIDE, texte, urlValide, paginer, lireContenu, imageAGarder, lireMedia, lireFichiersOeuvre };
