// Ouvre la base de données et la met à jour si besoin. Tous les modèles (dossier models/) passent par ce fichier.
// Il utilise :
// - fs : lit et écrit des fichiers et des dossiers ;
// - path : fabrique les chemins ;
// - better-sqlite3 : parle à la base SQLite, qui tient dans un seul fichier, data/artemotion.db.

const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');

// Dossiers des données, hors de Git. DATA_DIR permet aux tests d'utiliser un autre dossier, sans toucher à vos données.
const DOSSIER = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const DOSSIER_IMAGES = path.join(DOSSIER, 'uploads');
const DOSSIER_MEDIAS = path.join(DOSSIER, 'medias');
const DOSSIER_APERCUS = path.join(DOSSIER, 'apercus');
const DOSSIER_DECRITES = path.join(DOSSIER, 'images-decrites');
fs.mkdirSync(DOSSIER_IMAGES, { recursive: true });
fs.mkdirSync(DOSSIER_MEDIAS, { recursive: true });
fs.mkdirSync(DOSSIER_APERCUS, { recursive: true });
fs.mkdirSync(DOSSIER_DECRITES, { recursive: true });

// Le fichier n° 1 crée la version 1 de la base, le n° 2 la fait passer en version 2, etc.
// On ajoute toujours à la fin ; chaque fichier se termine par `PRAGMA user_version = <son numéro>`.
const MIGRATIONS = [
  'schema.sql', 'medias.sql', 'medias-membres.sql', 'commentaires-themes.sql',
  'oeuvres-contenu.sql', 'parametres-admin.sql', 'carte-personnelle.sql', 'posts-themes.sql',
  'contact-utilisateurs.sql', 'visites.sql', 'images-decrites.sql',
];

// `db` est la connexion à la base. WAL permet de lire pendant qu'on écrit ; foreign_keys fait respecter
// les liens entre les tables (par exemple : supprimer un post supprime ses commentaires).
const db = new Database(path.join(DOSSIER, 'artemotion.db'));
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

// Compare la version de la base avec la liste ci-dessus, et n'exécute que les fichiers manquants.
const version = db.pragma('user_version', { simple: true });
for (const fichier of MIGRATIONS.slice(version)) db.exec(fs.readFileSync(path.join(__dirname, fichier), 'utf8'));

module.exports = {
  db, DOSSIER, premierDemarrage: version === 0, DOSSIER_IMAGES, DOSSIER_MEDIAS, DOSSIER_APERCUS, DOSSIER_DECRITES,
};
