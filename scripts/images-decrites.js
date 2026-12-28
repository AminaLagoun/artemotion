// Copie les images décrites et leurs descriptions, d'après data/images-decrites.json.
// Usage : npm run images-decrites      (relançable : une image déjà copiée n'est pas retéléchargée)
// Drive n'est jamais modifié. Une description corrigée sur le site est gardée.
// Ce fichier utilise fs et path (les fichiers), app.js (prépare la base), ImageDecrite et extensionImage (reconnaît une image).
const fs = require('fs');
const path = require('path');
require('../app');
const { DOSSIER, DOSSIER_DECRITES } = require('../config/database');
const ImageDecrite = require('../models/ImageDecrite');
const { extensionImage } = require('../middleware/fichiers');

const PARALLELE = 4;

/** Télécharge une image de Drive et renvoie le nom de sa copie. */
async function copier(source) {
  if (!/^[\w-]{20,}$/.test(source)) throw new Error('identifiant Drive invalide');
  const reponse = await fetch(`https://drive.google.com/uc?export=download&id=${source}`, { signal: AbortSignal.timeout(60000) });
  if (!reponse.ok) throw new Error(`réponse ${reponse.status}`);
  const contenu = Buffer.from(await reponse.arrayBuffer());
  const ext = extensionImage(contenu);
  if (!ext) throw new Error('ce n’est pas une image affichable');
  fs.writeFileSync(path.join(DOSSIER_DECRITES, `${source}.partiel`), contenu);
  fs.renameSync(path.join(DOSSIER_DECRITES, `${source}.partiel`), path.join(DOSSIER_DECRITES, source + ext));
  return source + ext;
}

async function principal() {
  const file = JSON.parse(fs.readFileSync(path.join(DOSSIER, 'images-decrites.json'), 'utf8'));
  const copies = new Map(fs.readdirSync(DOSSIER_DECRITES).filter((f) => !f.endsWith('.partiel')).map((f) => [path.parse(f).name, f]));
  let faites = 0;
  let echecs = 0;
  await Promise.all(Array.from({ length: PARALLELE }, async () => {
    for (let i = file.shift(); i; i = file.shift()) {
      try {
        ImageDecrite.importer({ ...i, fichier: copies.get(i.source) || await copier(i.source) });
        faites++;
      } catch (e) {
        echecs++;
        console.error(`échec : ${i.dossier}/${i.nom} (${e.message})`);
      }
    }
  }));
  console.log(`${faites} images décrites, ${echecs} échec(s)`);
  if (echecs) process.exitCode = 1;
}

principal().catch((e) => { console.error(e.message); process.exitCode = 1; });
