const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');

const DOSSIER = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const DOSSIER_IMAGES = path.join(DOSSIER, 'uploads');
const DOSSIER_MEDIAS = path.join(DOSSIER, 'medias');
fs.mkdirSync(DOSSIER_IMAGES, { recursive: true });
fs.mkdirSync(DOSSIER_MEDIAS, { recursive: true });

const db = new Database(path.join(DOSSIER, 'artemotion.db'));
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

const premierDemarrage = db.pragma('user_version', { simple: true }) === 0;

if (premierDemarrage) {
  db.exec(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));
}

if (db.pragma('user_version', { simple: true }) < 2) {
  db.exec(fs.readFileSync(path.join(__dirname, 'medias.sql'), 'utf8'));
}
if (db.pragma('user_version', { simple: true }) < 3) {
  db.exec(fs.readFileSync(path.join(__dirname, 'medias-membres.sql'), 'utf8'));
}
if (db.pragma('user_version', { simple: true }) < 4) {
  db.exec(fs.readFileSync(path.join(__dirname, 'commentaires-themes.sql'), 'utf8'));
}
if (db.pragma('user_version', { simple: true }) < 5) {
  db.exec(fs.readFileSync(path.join(__dirname, 'oeuvres-contenu.sql'), 'utf8'));
}
if (db.pragma('user_version', { simple: true }) < 6) {
  db.exec(fs.readFileSync(path.join(__dirname, 'parametres-admin.sql'), 'utf8'));
}
if (db.pragma('user_version', { simple: true }) < 7) {
  db.exec(fs.readFileSync(path.join(__dirname, 'carte-personnelle.sql'), 'utf8'));
}

module.exports = { db, DOSSIER, premierDemarrage, DOSSIER_IMAGES, DOSSIER_MEDIAS };
