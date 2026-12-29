// Applique config/hierarchie.json : crée les émotions manquantes, puis redispose toute la carte.
// Usage : npm run hierarchie      (les déplacements faits à la main sont remplacés)
// Ce fichier utilise app.js (prépare la base), db, Theme, Hierarchie (les réglages) et models/disposition (le rangement).
require('../app');
const { db } = require('../config/database');
const Theme = require('../models/Theme');
const { decrire, reglages, trouverNoms, normaliser } = require('../models/Hierarchie');

db.transaction(() => {
  // Première étape : créer les émotions qui manquent, puis ranger la carte.
  const noms = trouverNoms();
  for (const nom of Object.keys(reglages.emotions)) {
    if (!noms.has(normaliser(nom))) {
      Theme.create({ nom, categorie: 'emotions' });
      console.log(`Thème créé : ${nom}`);
    }
  }
  require('../models/disposition')();
})();

const noms = trouverNoms();
// Seconde étape : signaler les noms des réglages qui n'existent pas sur le site (souvent une faute de frappe), et le bilan.
const cites = [
  ...reglages.relations.flatMap(([a, b]) => [a, b]),
  ...Object.entries(reglages.parents).flat(),
  ...Object.keys(reglages.niveaux),
  ...reglages.discrets,
  ...Object.entries(reglages.frises).flatMap(([nom, epoques]) => [nom, ...epoques.flatMap(([, noms]) => noms)]),
];
const inconnus = [...new Set(cites)].filter((n) => !noms.has(normaliser(n)));
if (inconnus.length) console.log(`Noms inconnus dans hierarchie.json, ignorés : ${inconnus.join(' ; ')}`);
const { themes, relations } = decrire();
for (const n of [1, 2, 3]) console.log(`Niveau ${n} : ${themes.filter((t) => t.niveau === n).length} thèmes`);
console.log(`${relations.length} relations entre thèmes`);
