// Relie des dossiers Google Drive aux thèmes, d'après data/dossiers-drive.json : { "thème": ["id du dossier", …] }.
// Usage : npm run dossiers-drive      (relançable ; les thèmes absents sont créés, un lien déjà présent n'est pas doublé)
// Ce fichier reste dans data/, hors de Git : il contient des adresses personnelles.
// Ce fichier utilise fs et path (lire le fichier), app.js (prépare la base), db et le modèle Theme.
const fs = require('fs');
const path = require('path');
require('../app');
const { db } = require('../config/database');
const Theme = require('../models/Theme');

// Le fichier est lu en entier, puis tout est ajouté d'un bloc : si un identifiant est faux, rien n'est enregistré.
const dossiers = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/dossiers-drive.json'), 'utf8'));
let ajoutes = 0;
db.transaction(() => {
  for (const [nom, ids] of Object.entries(dossiers)) {
    let theme = Theme.retrouver(nom);
    if (!theme) {
      theme = { id: Theme.create({ nom, categorie: 'emotions' }) };
      console.log(`Thème créé : ${nom}`);
    }
    for (const id of ids) {
      if (!/^[\w-]{20,}$/.test(id)) throw new Error(`Identifiant de dossier invalide pour « ${nom} » : ${id}`);
      if (db.prepare('SELECT 1 FROM medias WHERE theme_id = ? AND instr(url, ?)').get(theme.id, id)) continue;
      db.prepare(`INSERT INTO medias (theme_id, notion_id, type, titre, url, ordre) VALUES (?, ?, 'lien', ?, ?, 100000)`)
        .run(theme.id, `drive:${id}`, `Dossier Google Drive : ${nom}`, `https://drive.google.com/drive/folders/${id}`);
      ajoutes++;
    }
  }
})();
console.log(`${ajoutes} liens ajoutés`);
