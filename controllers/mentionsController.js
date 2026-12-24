const mentions = require('../config/mentions.json');

module.exports = {
  index: (req, res) => res.render('mentions', { mentions }),
};
