// Ambiance d'un thème : le nom du style (fond et police) de sa fiche, et le dessin affiché tout en bas.
// Les thèmes concernés sont dans config/ambiances.json, les styles dans public/css/ambiances.css.
// Ce fichier utilise, de Hierarchie : decrire (thèmes et relations), cleDe et normaliser (comparer des noms).

const { decrire, cleDe, normaliser } = require('./Hierarchie');
const { ambiances, fins } = require('../config/ambiances.json');

// Une ligne par ambiance : son nom, si elle s'étend aux thèmes liés, et les noms de ses thèmes.
const LISTE = Object.entries(ambiances)
  .map(([nom, { themes, lies = false }]) => ({ nom, lies, themes: new Set(themes.map(normaliser)) }));

// Le dessin de fin de chaque thème qui en a un.
const FINS = new Map(Object.entries(fins).map(([nom, fichier]) => [normaliser(nom), fichier]));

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

/** Adresse du dessin affiché à la fin d'un thème, vide s'il n'en a pas. */
function finDe(theme) {
  const fichier = FINS.get(cleDe(theme));
  return fichier ? `/img/fins/${fichier}` : '';
}

module.exports = { ambianceDe, finDe };
