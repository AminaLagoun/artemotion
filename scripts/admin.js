// Crée un compte administrateur, ou promeut un compte existant.
// Usage : npm run admin -- <pseudo>     (mot de passe : variable ADMIN_PASSWORD, sinon généré)
const crypto = require('crypto');
require('../app');
const User = require('../models/User');

const pseudo = process.argv[2];
if (!pseudo) {
  console.error('Usage : npm run admin -- <pseudo>');
  process.exit(1);
}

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
