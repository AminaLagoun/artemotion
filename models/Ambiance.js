const { decrire, cleDe, normaliser } = require('./Hierarchie');
const { ambiances } = require('../config/ambiances.json');

const LISTE = Object.entries(ambiances)
  .map(([nom, { themes, lies = false }]) => ({ nom, lies, themes: new Set(themes.map(normaliser)) }));

/** Noms des thèmes dont dépend un thème : son parent, et ceux auxquels il est relié sur la carte. */
function voisins(id) {
  const { themes, relations } = decrire();
  const ids = new Set([(themes.find((t) => t.id === id) || {}).parent]);
  for (const r of relations.filter((x) => x.source !== 'oeuvres')) {
    if (r.a === id) ids.add(r.b);
    if (r.b === id) ids.add(r.a);
  }
  return themes.filter((t) => ids.has(t.id)).map(cleDe);
}

/** Nom de l'ambiance d'un thème, vide s'il n'en a pas. */
function ambianceDe(theme) {
  const propre = LISTE.find((a) => a.themes.has(cleDe(theme)));
  if (propre) return propre.nom;
  const proches = voisins(theme.id);
  const heritee = LISTE.find((a) => a.lies && proches.some((nom) => a.themes.has(nom)));
  return heritee ? heritee.nom : '';
}

module.exports = { ambianceDe };
