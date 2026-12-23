const { db } = require('../config/database');
const reglages = require('../config/hierarchie.json');

const POLICES = { 0: 330, 1: 230, 2: 145, 3: 70 }; // émotion, important, moyen, petit
const PETITE_BASE = 30; // sous ce nombre de thèmes, on n'en cache aucun

const cleDe = (t) => normaliser(t.nom_origine || t.nom); // les réglages citent les noms d'origine
const normaliser = (nom) => nom.normalize('NFC').toLowerCase();

/** Coupe un nom de thème en lignes et estime son encombrement. */
function encombrement(nom, police, imposees) {
  const lignes = imposees || [''];
  for (const mot of imposees ? [] : nom.split(' ')) {
    const suite = `${lignes[lignes.length - 1]} ${mot}`.trim();
    if (suite.length * police * 0.53 > police * 8 && lignes[lignes.length - 1]) lignes.push(mot);
    else lignes[lignes.length - 1] = suite;
  }
  return {
    lignes,
    l: Math.max(...lignes.map((m) => m.length)) * police * 0.55 + 50,
    h: lignes.length * police * 1.25 + 30,
  };
}

/**
 * Place de chaque thème dans la hiérarchie : niveau 1 (important), 2 (moyen) ou 3 (petit, montré au survol
 * de son parent), et relations entre thèmes : celles du fichier hierarchie.json et les œuvres communes.
 */
function decrire({ masquees = false } = {}) {
  const themes = db.prepare(`SELECT t.*, (SELECT COUNT(*) FROM medias m WHERE m.theme_id = t.id)
    + (SELECT COUNT(*) FROM oeuvre_themes o WHERE o.theme_id = t.id) AS contenus FROM themes t ORDER BY t.id`).all();
  const parNom = new Map(themes.map((t) => [cleDe(t), t]));
  const trouver = (nom) => parNom.get(normaliser(nom));

  const relations = new Map();
  const relier = (a, b, source) => {
    if (!a || !b || a === b) return;
    const cle = [a.id, b.id].sort((x, y) => x - y).join('-');
    if (!relations.has(cle)) relations.set(cle, { a: a.id, b: b.id, source });
  };
  for (const [a, b, source] of reglages.relations) relier(trouver(a), trouver(b), source);
  const parId = new Map(themes.map((t) => [t.id, t]));
  for (const { a, b } of db.prepare(`SELECT DISTINCT x.theme_id a, y.theme_id b FROM oeuvre_themes x
    JOIN oeuvre_themes y ON y.oeuvre_id = x.oeuvre_id AND y.theme_id > x.theme_id`).all()) {
    relier(parId.get(a), parId.get(b), 'oeuvres');
  }

  const emotions = new Map(Object.entries(reglages.emotions).map(([nom, c]) => [normaliser(nom), c]));
  const imposes = new Map(Object.entries(reglages.niveaux).map(([nom, n]) => [normaliser(nom), n]));
  const { important, moyen } = reglages.seuils;
  for (const t of themes) {
    const emotion = emotions.get(cleDe(t));
    t.emotion = Boolean(emotion);
    t.couleur = t.couleur_choisie || emotion || (reglages.categories[t.categorie] || {}).couleur || t.couleur;
    const impose = themes.length > PETITE_BASE && imposes.get(cleDe(t));
    t.niveau = impose || (emotion || t.contenus >= important ? 1 : t.contenus >= moyen || themes.length <= PETITE_BASE ? 2 : 3);
  }
  const visible = (t) => t && t.niveau < 3;
  const plusGros = (liste) => liste.filter(visible).sort((a, b) => b.contenus - a.contenus)[0];
  const parentes = new Map(Object.entries(reglages.parents).map(([e, p]) => [normaliser(e), p]));
  /** Parent réglé dans le fichier ; s'il est lui-même caché, on remonte jusqu'à un thème visible. */
  const remonter = (t, vus = new Set()) => {
    if (visible(t) || !t || vus.has(t)) return t;
    vus.add(t);
    return remonter(trouver(parentes.get(cleDe(t)) || ''), vus);
  };
  for (const t of themes.filter((x) => x.niveau === 3)) {
    const prevu = remonter(t);
    const voisins = [...relations.values()].filter((r) => r.a === t.id || r.b === t.id)
      .map((r) => parId.get(r.a === t.id ? r.b : r.a));
    const parent = [prevu, voisins.find(visible), t.categorie && plusGros(themes.filter((x) => x.categorie === t.categorie))].find(visible);
    if (parent) t.parent = parent.id;
  }
  const corps = new Map(themes.length > PETITE_BASE ? Object.entries(reglages.silhouette).map(([n, p]) => [normaliser(n), p]) : []);
  for (const t of themes) {
    if (t.niveau === 3 && !t.parent) t.niveau = 2; // sans parent, il serait introuvable
    if (t.niveau < 3) t.silhouette = corps.get(cleDe(t)); // nom écrit dans le dessin du corps
    const { police, lignes } = t.silhouette || {};
    t.police = police || POLICES[t.emotion ? 0 : t.niveau];
    Object.assign(t, encombrement(t.nom, t.police, lignes && lignes.join(' ') === t.nom ? [...lignes] : null));
  }
  // Les relations supprimées par un administrateur restent connues, pour pouvoir être rétablies.
  const cachees = new Set(db.prepare('SELECT a, b FROM relations_masquees').all().map((r) => `${r.a}-${r.b}`));
  const liste = [...relations.values()].map((r) => ({ ...r, masquee: cachees.has([r.a, r.b].sort((x, y) => x - y).join('-')) }));
  return { themes, relations: masquees ? liste : liste.filter((r) => !r.masquee) };
}

module.exports = { decrire, reglages, trouverNoms: () => new Set(db.prepare('SELECT nom, nom_origine FROM themes').all().map((t) => cleDe(t))), normaliser };
