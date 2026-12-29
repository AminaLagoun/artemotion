// Importance des thèmes sur la carte : lesquels sont gros, petits ou cachés, leur couleur et leurs relations.
// Ce fichier utilise db (la base) et les réglages de config/hierarchie.json, que l'on peut changer sans programmer.

const { db } = require('../config/database');
const reglages = require('../config/hierarchie.json');

// Taille des lettres selon l'importance du thème.
const POLICES = { 0: 330, 1: 250, 2: 190, 3: 70 }; // émotion, important, moyen, petit
const PETITE_BASE = 30; // jusqu'à ce nombre de thèmes, on n'en cache aucun

// Petites fonctions de comparaison : un nom sans majuscule, le nom d'origine d'un thème, une paire de thèmes
// écrite toujours dans le même ordre, et « ce thème se voit-il sans zoom ? ».
const normaliser = (nom) => nom.normalize('NFC').toLowerCase();
const cleDe = (t) => normaliser(t.nom_origine || t.nom); // les réglages citent les noms d'origine
const clePaire = (a, b) => (a < b ? `${a}-${b}` : `${b}-${a}`);
const visible = (t) => Boolean(t) && t.niveau < 3;

// Transforme chaque partie des réglages en table « nom du thème → valeur », rapide à consulter.
const parNom = (reglage) => new Map(Object.entries(reglage).map(([nom, valeur]) => [normaliser(nom), valeur]));
const EMOTIONS = parNom(reglages.emotions);
const NIVEAUX = parNom(reglages.niveaux);
const PARENTS = parNom(reglages.parents);
const SILHOUETTE = parNom(reglages.silhouette);
const FRISES = parNom(reglages.frises);
const DISCRETS = new Set(reglages.discrets.map(normaliser)); // écrits en petit, ils grandissent au survol

/** Coupe un nom de thème en lignes d'une longueur raisonnable. */
function couperEnLignes(nom) {
  const lignes = [''];
  for (const mot of nom.split(' ')) {
    const derniere = lignes.length - 1;
    const suite = `${lignes[derniere]} ${mot}`.trim();
    if (suite.length * 0.53 > 8 && lignes[derniere]) lignes.push(mot);
    else lignes[derniere] = suite;
  }
  return lignes;
}

/** Largeur et hauteur approchées d'un nom sur la carte. */
const encombrement = (lignes, police) => ({
  l: Math.max(...lignes.map((m) => m.length)) * police * 0.55 + 50,
  h: lignes.length * police * 1.25 + 30,
});

// Tous les thèmes, avec leur nombre de contenus (médias et œuvres).
const lireThemes = () => db.prepare(`SELECT t.*, (SELECT COUNT(*) FROM medias m WHERE m.theme_id = t.id)
  + (SELECT COUNT(*) FROM oeuvre_themes o WHERE o.theme_id = t.id) AS contenus FROM themes t ORDER BY t.id`).all();

/**
 * Relations entre thèmes : celles du fichier de réglages, puis les œuvres communes.
 * `masquee` : supprimée par un administrateur.
 */
function lireRelations(trouver) {
  const masquees = new Set(db.prepare('SELECT a, b FROM relations_masquees').all().map((r) => clePaire(r.a, r.b)));
  const relations = new Map();
  const relier = (a, b, source) => {
    const cle = clePaire(a, b);
    if (a !== b && !relations.has(cle)) relations.set(cle, { a, b, source, masquee: masquees.has(cle) });
  };
  for (const [nomA, nomB, source] of reglages.relations) {
    const [a, b] = [trouver(nomA), trouver(nomB)];
    if (a && b) relier(a.id, b.id, source);
  }
  const communes = db.prepare(`SELECT DISTINCT x.theme_id a, y.theme_id b FROM oeuvre_themes x
    JOIN oeuvre_themes y ON y.oeuvre_id = x.oeuvre_id AND y.theme_id > x.theme_id`).all();
  for (const { a, b } of communes) relier(a, b, 'oeuvres');
  return [...relations.values()];
}

/** Niveau d'un thème : 1 (important), 2 (moyen) ou 3 (petit, montré au survol de son parent). */
function niveauDe(t, petiteBase) {
  const impose = !petiteBase && NIVEAUX.get(cleDe(t));
  if (impose) return impose;
  if (t.emotion || t.contenus >= reglages.seuils.important) return 1;
  return petiteBase || t.contenus >= reglages.seuils.moyen ? 2 : 3;
}

// Couleur d'un thème, par ordre de priorité : choisie par un administrateur, émotion, catégorie, couleur de départ.
function couleurDe(t) {
  const { couleur } = reglages.categories[t.categorie] || {};
  return t.couleur_choisie || EMOTIONS.get(cleDe(t)) || couleur || t.couleur;
}

/** Parent réglé dans le fichier ; s'il est lui-même caché, on remonte jusqu'à un thème visible. */
function parentRegle(t, trouver, vus = new Set()) {
  if (!t || visible(t) || vus.has(t)) return t;
  vus.add(t);
  return parentRegle(trouver(PARENTS.get(cleDe(t)) || ''), trouver, vus);
}

/** Thème visible dont dépend un petit thème : réglé, sinon relié, sinon le plus fourni de sa catégorie. */
function trouverParent(t, { themes, relations, trouver, parId }) {
  const regle = parentRegle(t, trouver);
  if (visible(regle)) return regle;
  const relie = relations.filter((r) => r.a === t.id || r.b === t.id)
    .map((r) => parId.get(r.a === t.id ? r.b : r.a)).find(visible);
  if (relie || !t.categorie) return relie;
  return themes.filter((x) => x.categorie === t.categorie && visible(x)).sort((a, b) => b.contenus - a.contenus)[0];
}

/** Taille, lignes et place éventuelle dans le dessin du corps. */
function mettreEnForme(t, petiteBase) {
  const place = !petiteBase && visible(t) ? SILHOUETTE.get(cleDe(t)) : undefined;
  const { police, lignes } = place || {};
  const lignesValables = lignes && lignes.join(' ') === t.nom; // faux si le thème a été renommé
  t.silhouette = place;
  t.police = police || POLICES[t.emotion ? 0 : t.niveau];
  t.lignes = lignesValables ? lignes : couperEnLignes(t.nom);
  Object.assign(t, encombrement(t.lignes, t.police));
}

/** Époques de la frise d'un thème, avec les numéros des thèmes qui existent encore ; undefined s'il n'a pas de frise. */
function friseDe(t, trouver) {
  const epoques = (FRISES.get(cleDe(t)) || [])
    .map(([periode, noms]) => ({ periode, themes: noms.map(trouver).filter(Boolean).map((x) => x.id) }))
    .filter((e) => e.themes.length);
  return epoques.length ? epoques : undefined;
}

/**
 * Tous les thèmes avec leur place dans la hiérarchie, et leurs relations.
 * `masquees` ajoute les relations supprimées par un administrateur, pour pouvoir les rétablir.
 */
function decrire({ masquees = false } = {}) {
  const themes = lireThemes();
  const petiteBase = themes.length <= PETITE_BASE;
  const parId = new Map(themes.map((t) => [t.id, t]));
  const parCle = new Map(themes.map((t) => [cleDe(t), t]));
  const trouver = (nom) => parCle.get(normaliser(nom));
  const relations = lireRelations(trouver);

  for (const t of themes) {
    t.emotion = EMOTIONS.has(cleDe(t));
    t.couleur = couleurDe(t);
    t.niveau = niveauDe(t, petiteBase);
    t.discret = DISCRETS.has(cleDe(t));
    t.frise = friseDe(t, trouver);
  }
  const petits = themes.filter((t) => t.niveau === 3);
  for (const t of petits) {
    const parent = trouverParent(t, { themes, relations, trouver, parId });
    if (parent) t.parent = parent.id;
  }
  for (const t of petits) if (!t.parent) t.niveau = 2; // sans parent, il serait introuvable
  for (const t of themes) mettreEnForme(t, petiteBase);
  return { themes, relations: masquees ? relations : relations.filter((r) => !r.masquee) };
}

// Noms de tous les thèmes de la base, pour repérer ceux qui manquent.
const trouverNoms = () => new Set(db.prepare('SELECT nom, nom_origine FROM themes').all().map(cleDe));

/** Une relation automatique serait recalculée à chaque fois : on ne la supprime pas, on la note comme « masquée ». */
const masquerRelation = (a, b) => db.prepare('INSERT OR IGNORE INTO relations_masquees (a, b) VALUES (?, ?)').run(a, b);
// Retire cette note : la relation revient sur la carte.
const retablirRelation = (a, b) => db.prepare('DELETE FROM relations_masquees WHERE a = ? AND b = ?').run(a, b);

module.exports = { masquerRelation, retablirRelation, decrire, reglages, trouverNoms, normaliser, cleDe };
