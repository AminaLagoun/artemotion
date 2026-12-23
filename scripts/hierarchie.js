// Applique config/hierarchie.json : crée les émotions manquantes, puis redispose toute la carte.
// Usage : npm run hierarchie      (les déplacements faits à la main sont remplacés)
require('../app');
const { db } = require('../config/database');
const Theme = require('../models/Theme');
const { decrire, reglages, trouverNoms, normaliser } = require('../models/Hierarchie');

db.transaction(() => {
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
const cites = [
  ...reglages.relations.flatMap(([a, b]) => [a, b]),
  ...Object.entries(reglages.parents).flat(),
  ...Object.keys(reglages.niveaux),
];
const inconnus = [...new Set(cites)].filter((n) => !noms.has(normaliser(n)));
if (inconnus.length) console.log(`Noms inconnus dans hierarchie.json, ignorés : ${inconnus.join(' ; ')}`);
const { themes, relations } = decrire();
for (const n of [1, 2, 3]) console.log(`Niveau ${n} : ${themes.filter((t) => t.niveau === n).length} thèmes`);
console.log(`${relations.length} relations entre thèmes`);
