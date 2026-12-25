const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');

const DOSSIER = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const DOSSIER_IMAGES = path.join(DOSSIER, 'uploads');
const DOSSIER_MEDIAS = path.join(DOSSIER, 'medias');
const DOSSIER_APERCUS = path.join(DOSSIER, 'apercus');
fs.mkdirSync(DOSSIER_IMAGES, { recursive: true });
fs.mkdirSync(DOSSIER_MEDIAS, { recursive: true });
fs.mkdirSync(DOSSIER_APERCUS, { recursive: true });

// Le fichier n° 1 crée la version 1 de la base, le n° 2 la fait passer en version 2, etc.
// On ajoute toujours à la fin ; chaque fichier se termine par `PRAGMA user_version = <son numéro>`.
const MIGRATIONS = [
  'schema.sql', 'medias.sql', 'medias-membres.sql', 'commentaires-themes.sql',
  'oeuvres-contenu.sql', 'parametres-admin.sql', 'carte-personnelle.sql', 'posts-themes.sql',
  'contact-utilisateurs.sql',
];

const db = new Database(path.join(DOSSIER, 'artemotion.db'));
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

const version = db.pragma('user_version', { simple: true });
for (const fichier of MIGRATIONS.slice(version)) db.exec(fs.readFileSync(path.join(__dirname, fichier), 'utf8'));

module.exports = { db, DOSSIER, premierDemarrage: version === 0, DOSSIER_IMAGES, DOSSIER_MEDIAS, DOSSIER_APERCUS };
