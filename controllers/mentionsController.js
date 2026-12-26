// Page « Mentions légales ». Son contenu (éditeur, contact, hébergeur) se règle dans config/mentions.json.

const mentions = require('../config/mentions.json');

module.exports = {
  index: (req, res) => res.render('mentions', { mentions }),
};
