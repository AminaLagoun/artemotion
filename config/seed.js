// Contenu d'exemple, créé une seule fois, quand la base est toute neuve (« seed » veut dire « graine »).
// Il utilise les modèles Theme et Oeuvre pour enregistrer les exemples.

const Theme = require('../models/Theme');
const Oeuvre = require('../models/Oeuvre');

// Pour chaque thème : nom, couleur, puis place sur la carte (x vers la droite, y vers le bas).
const THEMES = [
  ['amour', '#d1264a', -430, -250],
  ['joie', '#b57600', 330, -330],
  ['corps', '#b4532f', -20, -10],
  ['pieds', '#1f7f5c', 420, 290],
  ['mains', '#2f58c4', -470, 270],
  ['western', '#84541f', 900, -80],
  ['policier', '#43306e', -980, 10],
];

// Pour chaque œuvre : titre, auteur, édition, date, support, thèmes.
const OEUVRES = [
  ['Belle du Seigneur', 'Albert Cohen', 'Gallimard', '1968', 'Livre', ['amour', 'corps']],
  ['Le Baiser', 'Gustav Klimt', '', '1908', 'Peinture', ['amour', 'corps']],
  ['La Danse', 'Henri Matisse', '', '1910', 'Peinture', ['joie', 'corps', 'pieds']],
  ['Les Raboteurs de parquet', 'Gustave Caillebotte', '', '1875', 'Peinture', ['corps', 'mains']],
  ['Mains en prière', 'Albrecht Dürer', '', '1508', 'Autre', ['mains']],
  ['Souliers', 'Vincent van Gogh', '', '1886', 'Peinture', ['pieds']],
  ['Fort Navajo (Blueberry)', 'Charlier et Giraud', 'Dargaud', '1965', 'BD', ['western']],
  ["La Mine d'or de Dick Digger", 'Morris', 'Dupuis', '1949', 'BD', ['western', 'joie']],
  ['Le Chien des Baskerville', 'Arthur Conan Doyle', 'George Newnes', '1902', 'Livre', ['policier']],
  ['Quelque part entre les ombres (Blacksad)', 'Díaz Canales et Guarnido', 'Dargaud', '2000', 'BD', ['policier', 'amour']],
];

// `ids` retient le numéro donné à chaque thème, pour pouvoir y relier les œuvres.
module.exports = function seed() {
  const ids = {};
  for (const [nom, couleur, x, y] of THEMES) ids[nom] = Theme.create({ nom, couleur, x, y });
  for (const [titre, auteur, edition, date, support, themes] of OEUVRES) {
    Oeuvre.create({ titre, auteur, edition, date, support, themes: themes.map((t) => ids[t]), user_id: null });
  }
};
