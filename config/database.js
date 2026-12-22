const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');

const DOSSIER = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const DOSSIER_IMAGES = path.join(DOSSIER, 'uploads');
fs.mkdirSync(DOSSIER_IMAGES, { recursive: true });

const db = new Database(path.join(DOSSIER, 'artemotion.db'));
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

const premierDemarrage = db.pragma('user_version', { simple: true }) === 0;

if (premierDemarrage) {
  db.exec(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));
}

module.exports = { db, premierDemarrage, DOSSIER_IMAGES };
