// Compteur de clics : combien de fois chaque page a été ouverte, jour par jour. On ne sait jamais par qui.
// Ce fichier utilise db (la base) et les modèles Theme, Oeuvre et Post, pour afficher le nom des pages.
const { db } = require('../config/database');
const Theme = require('./Theme');
const Oeuvre = require('./Oeuvre');
const Post = require('./Post');

// Pages comptées, avec leur nom. Les autres (formulaires, gestion, fichiers) sont ignorées.
const PAGES = {
  '/': 'Carte', '/themes': 'Liste des thèmes', '/oeuvres': 'Liste des œuvres', '/posts': 'Liste des posts',
  '/comments': 'Commentaires', '/recherche': 'Recherche', '/aide': 'Aide pas à pas', '/mentions-legales': 'Mentions légales',
  '/connexion': 'Connexion', '/inscription': 'Inscription', '/compte': 'Mon compte',
};
const FICHES = { themes: ['Thème', Theme], oeuvres: ['Œuvre', Oeuvre], posts: ['Post', Post] };

/** Date du jour en France, sous la forme 2026-12-26. `avant` recule de ce nombre de jours. */
const jour = (avant = 0) => new Date(Date.now() - avant * 24 * 3600 * 1000).toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });

/** Page à compter pour une adresse, ou null. La page d'un thème et sa fiche sur la carte comptent ensemble. */
function pageDe(adresse) {
  const [, type, id] = /^\/(themes|oeuvres|posts|comments)\/(\d+)(?:\/panneau)?\/?$/.exec(adresse) || [];
  if (type) return type === 'comments' ? '/comments' : `/${type}/${Number(id)}`;
  const simple = adresse.replace(/(.)\/$/, '$1');
  return Object.prototype.hasOwnProperty.call(PAGES, simple) ? simple : null;
}

/** Nom lisible d'une page comptée. */
function nommer(page) {
  if (PAGES[page]) return PAGES[page];
  const [, type, id] = page.split('/');
  const [nom, modele] = FICHES[type];
  const element = modele.find(id);
  return `${nom} : ${element ? element.nom || element.titre : 'supprimé'}`;
}

module.exports = {
  pageDe,

  /** Ajoute un clic à cette page, pour aujourd'hui. */
  compter: (page) => db.prepare(`INSERT INTO visites (jour, page, nombre) VALUES (?, ?, 1)
    ON CONFLICT (jour, page) DO UPDATE SET nombre = nombre + 1`).run(jour(), page),

  /** Clics des derniers jours, du plus récent au plus ancien. Un jour sans clic vaut 0. */
  parJour(jours) {
    const comptes = new Map(db.prepare('SELECT jour, SUM(nombre) n FROM visites WHERE jour >= ? GROUP BY jour')
      .all(jour(jours - 1)).map((l) => [l.jour, l.n]));
    return Array.from({ length: jours }, (_, i) => ({ jour: jour(i), nombre: comptes.get(jour(i)) || 0 }));
  },

  /** Pages les plus ouvertes des derniers jours. */
  pages: (jours, max) => db.prepare(`SELECT page, SUM(nombre) nombre FROM visites WHERE jour >= ?
    GROUP BY page ORDER BY nombre DESC, page LIMIT ?`).all(jour(jours - 1), max)
    .map((l) => ({ ...l, nom: nommer(l.page) })),

  /** Tous les clics depuis le début, et le premier jour compté. */
  total: () => db.prepare('SELECT COALESCE(SUM(nombre), 0) nombre, MIN(jour) debut FROM visites').get(),
};
