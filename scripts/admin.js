// Crée un compte administrateur, ou promeut un compte existant.
// Usage : npm run admin -- <pseudo>     (mot de passe : variable ADMIN_PASSWORD, sinon généré)
// Ce fichier utilise crypto (tire un mot de passe au hasard), app.js (prépare la base) et le modèle User.
const crypto = require('crypto');
require('../app');
const User = require('../models/User');

// process.argv contient les mots écrits après la commande.
const pseudo = process.argv[2];
if (!pseudo) {
  console.error('Usage : npm run admin -- <pseudo>');
  process.exit(1);
}

// Le compte existe déjà : on lui donne le rôle d'administrateur. Sinon, on le crée.
const existant = User.findByPseudo(pseudo);
if (existant) {
  User.promouvoir(existant.id);
  console.log(`« ${existant.pseudo} » est maintenant administrateur.`);
} else {
  const motDePasse = process.env.ADMIN_PASSWORD || crypto.randomBytes(9).toString('base64url');
  User.create({ pseudo, motDePasse, role: 'admin' });
  console.log(`Administrateur « ${pseudo} » créé.`);
  if (!process.env.ADMIN_PASSWORD) console.log(`Mot de passe : ${motDePasse}`);
}
