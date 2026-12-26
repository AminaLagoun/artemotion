// Copie la base et les réglages dans data/sauvegardes/<date>. Usage : npm run sauvegarde
// Les médias (data/medias, plusieurs Go) ne sont pas copiés. Le site peut rester ouvert.
// Ce fichier utilise fs et path (copier des fichiers) et better-sqlite3 (copier la base sans l'abîmer, même en service).
const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');

// Dossier du projet, dossier des données, et fichiers de réglages à copier.
const RACINE = path.join(__dirname, '..');
const DONNEES = process.env.DATA_DIR || path.join(RACINE, 'data');
const REGLAGES = ['hierarchie.json', 'synonymes.json'].map((f) => path.join(RACINE, 'config', f));

// Écrit un nombre sur deux chiffres, puis la date et l'heure sous la forme 2026-12-25_15-22-39.
const deux = (n) => String(n).padStart(2, '0');
function horodatage(d = new Date()) {
  const jour = [d.getFullYear(), deux(d.getMonth() + 1), deux(d.getDate())].join('-');
  return `${jour}_${[d.getHours(), d.getMinutes(), d.getSeconds()].map(deux).join('-')}`;
}

/** Ouvre la copie de la base et s'assure qu'elle est lisible et complète. */
function verifier(fichier) {
  const copie = new Database(fichier);
  try {
    copie.pragma('journal_mode = DELETE'); // un seul fichier, sans annexes -wal et -shm
    if (copie.pragma('integrity_check', { simple: true }) !== 'ok') throw new Error('La copie de la base est abîmée.');
  } finally {
    copie.close();
  }
}

/** Renvoie le dossier créé. Une sauvegarde ratée ne laisse pas de dossier incomplet. */
async function sauvegarder() {
  const dossier = path.join(DONNEES, 'sauvegardes', horodatage());
  fs.mkdirSync(path.dirname(dossier), { recursive: true });
  fs.mkdirSync(dossier); // échoue si elle existe déjà : on n'écrase jamais une sauvegarde
  try {
    const base = new Database(path.join(DONNEES, 'artemotion.db'), { readonly: true, fileMustExist: true });
    try {
      await base.backup(path.join(dossier, 'artemotion.db'));
    } finally {
      base.close();
    }
    verifier(path.join(dossier, 'artemotion.db'));
    const reglages = [...REGLAGES, path.join(DONNEES, 'dossiers-drive.json')].filter((f) => fs.existsSync(f));
    for (const f of reglages) fs.copyFileSync(f, path.join(dossier, path.basename(f)));
    const images = path.join(DONNEES, 'uploads');
    if (fs.existsSync(images)) fs.cpSync(images, path.join(dossier, 'uploads'), { recursive: true });
  } catch (e) {
    fs.rmSync(dossier, { recursive: true, force: true });
    throw e;
  }
  return dossier;
}

if (require.main === module) {
  sauvegarder().then((dossier) => {
    console.log(`Sauvegarde créée : ${dossier}`);
    console.log(fs.readdirSync(dossier).map((f) => `  ${f}`).join('\n'));
  }).catch((e) => {
    console.error(`Sauvegarde impossible : ${e.message}`);
    process.exitCode = 1;
  });
}

module.exports = { sauvegarder };
