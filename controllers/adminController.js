// Page « Administration et gestion » (⚙️), réservée aux administrateurs : listes, modifications et suppressions.
// Un contrôleur reçoit la demande, appelle les modèles, puis affiche une page ou renvoie vers une autre.
//
// Ce fichier utilise :
// - db et les modèles User, Theme, Oeuvre, Post, Comment, Link, Media : lisent et modifient la base ;
// - Visite : le compteur de clics ;
// - decrire (Hierarchie) : les thèmes avec leur couleur et leurs relations sur la carte ;
// - plier (Recherche) : compare des textes sans tenir compte des accents ni des majuscules ;
// - erreur, retourAdmin : signalent un problème, retrouvent la page d'où l'on vient ;
// - texte, urlValide : nettoient et vérifient ce qui a été écrit ;
// - effacerImages, effacerMedias : effacent les fichiers devenus inutiles.

const { db } = require('../config/database');
const User = require('../models/User');
const Theme = require('../models/Theme');
const Oeuvre = require('../models/Oeuvre');
const Post = require('../models/Post');
const Comment = require('../models/Comment');
const Link = require('../models/Link');
const Media = require('../models/Media');
const Visite = require('../models/Visite');
const { decrire } = require('../models/Hierarchie');
const { plier } = require('../models/Recherche');
const { erreur, retourAdmin } = require('../middleware/auth');
const { ADRESSE_INVALIDE, texte, urlValide } = require('../middleware/contenu');
const { effacerImages, effacerMedias } = require('../middleware/fichiers');

// Lignes par page, longueur maximale d'un nom de thème, et une fonction qui raccourcit un texte trop long avec « … ».
const PAR_PAGE = 50;
const NOM_MAX = 60;
const couper = (s, max) => (s.length > max ? `${s.slice(0, max - 1)}…` : s);

/** Nom lisible d'un élément de la carte. */
function nommer(type, id) {
  const e = { theme: Theme, oeuvre: Oeuvre, post: Post, comment: Comment }[type].find(id);
  return e ? e.nom || e.titre || couper(e.texte, 40) : 'élément supprimé';
}
// Nom de ce qui a été commenté : un post, une œuvre, un thème, ou rien.
const parentDe = (c) => {
  const [type, id] = [['post', c.post_id], ['oeuvre', c.oeuvre_id], ['theme', c.theme_id]].find(([, i]) => i) || [];
  return type ? nommer(type, id) : 'libre sur la carte';
};

/**
 * Sections de la page. Chaque ligne : { nom, detail, url?, modifier?, supprimer?, retablir?, question? }.
 * `supprimer` et `retablir` sont les adresses appelées par les boutons.
 */
const SECTIONS = {
  themes: ['Thèmes', () => Theme.all().sort((a, b) => a.nom.localeCompare(b.nom, 'fr', { numeric: true })).map((t) => ({
    nom: t.nom, detail: t.categorie || 'sans catégorie', url: `/themes/${t.id}`,
    modifier: `/admin/themes/${t.id}/update`, supprimer: `/admin/themes/${t.id}/delete`,
    question: `Supprimer le thème « ${t.nom} », ses traits, ses médias et ses commentaires ?`,
  }))],
  oeuvres: ['Œuvres', () => Oeuvre.all().map((o) => ({
    nom: o.titre, detail: `${o.auteur}, ${o.date}`, url: `/oeuvres/${o.id}`,
    modifier: `/oeuvres/${o.id}/update`, supprimer: `/oeuvres/${o.id}/delete`,
    question: `Supprimer l’œuvre « ${o.titre} », ses fichiers et ses commentaires ?`,
  }))],
  liens: ['Liens et vidéos', () => Media.adresses().map((m) => ({
    nom: m.titre || m.url, detail: `${m.type === 'video' ? 'Vidéo' : 'Lien'} · ${m.theme}${m.titre ? ` · ${m.url}` : ''}`,
    url: `/themes/${m.theme_id}#media-${m.id}`,
    modifier: `/admin/liens/${m.id}/update`, supprimer: `/medias/${m.id}/delete`, question: 'Supprimer ce lien ?',
  }))],
  traits: ['Traits', (moi) => {
    const noms = new Map(Theme.all().map((t) => [t.id, t.nom]));
    return [
      ...Link.visibles(moi).map((l) => ({
        nom: `${nommer(l.source_type, l.source_id)} – ${nommer(l.cible_type, l.cible_id)}`, detail: `Tracé par ${l.pseudo}`,
        supprimer: `/admin/traits/${l.id}/delete`, question: 'Supprimer ce trait ?',
      })),
      ...decrire({ masquees: true }).relations.map((r) => ({
        nom: `${noms.get(r.a)} – ${noms.get(r.b)}`,
        detail: `Automatique : ${r.source === 'oeuvres' ? 'œuvre en commun' : 'relation de la carte'}${r.masquee ? ' · supprimé' : ''}`,
        [r.masquee ? 'retablir' : 'supprimer']: `/admin/relations/${r.a}/${r.b}/${r.masquee ? 'retablir' : 'delete'}`,
        question: r.masquee ? '' : 'Supprimer ce trait de la carte ?',
      })),
    ];
  }],
  commentaires: ['Commentaires', () => Comment.all().reverse().map((c) => ({
    nom: couper(c.texte, 160), detail: `${c.pseudo} · ${parentDe(c)}`, url: `/?ouvrir=comment-${c.id}`,
    supprimer: `/comments/${c.id}/delete`, question: 'Supprimer ce commentaire ?',
  }))],
  posts: ['Posts', () => Post.all().map((p) => ({
    nom: p.titre, detail: p.pseudo, url: `/posts/${p.id}`,
    supprimer: `/posts/${p.id}/delete`, question: 'Supprimer ce post et ses commentaires ?',
  }))],
  utilisateurs: ['Utilisateurs', (moi) => User.all().map((u) => ({
    nom: u.pseudo,
    detail: [u.role === 'admin' ? 'administrateur' : 'membre', u.id === moi.id && 'vous', u.email, u.telephone].filter(Boolean).join(' · '),
    supprimer: u.id === moi.id ? '' : `/admin/users/${u.id}/delete`,
    question: `Supprimer le compte ${u.pseudo}, ses posts, ses médias, ses commentaires et ses traits ?`,
  }))],
};
// Liste des rubriques, pour le menu en haut de la page.
const noms = [...Object.entries(SECTIONS).map(([cle, [nom]]) => ({ cle, nom })), { cle: 'visites', nom: 'Visites' },
  { cle: 'images', nom: 'Images décrites' }];

// Affiche une rubrique : vérifie qu'elle existe, applique le filtre écrit, puis ne montre qu'une page de 50 lignes.
function page(req, res, section, erreurs = []) {
  if (!Object.prototype.hasOwnProperty.call(SECTIONS, section)) throw erreur(404, 'Cette page n’existe pas.');
  const [nom, lister] = SECTIONS[section];
  const filtre = texte(req.query.filtre, 100);
  const cherche = plier(filtre).trim();
  const toutes = lister(req.user);
  const lignes = cherche ? toutes.filter((l) => plier(`${l.nom} ${l.detail}`).includes(cherche)) : toutes;
  const pages = Math.max(1, Math.ceil(lignes.length / PAR_PAGE));
  const numero = Math.min(pages, Math.max(1, parseInt(req.query.page, 10) || 1));
  const adresse = (n) => `/admin/${section}?${new URLSearchParams({ ...(filtre && { filtre }), page: n })}`;
  res.status(erreurs.length ? 422 : 200).render('admin/index', {
    sections: noms, section, nom, filtre, erreurs, total: lignes.length, pages, numero, adresse,
    lignes: lignes.slice((numero - 1) * PAR_PAGE, numero * PAR_PAGE),
  });
}

// Trouve le thème demandé, ou répond « introuvable ».
function chargerTheme(id) {
  const theme = Theme.find(id);
  if (!theme) throw erreur(404, 'Ce thème n’existe plus.');
  return theme;
}

// Trouve un lien ou une vidéo en ligne. Les fichiers envoyés ne se modifient pas ici.
function chargerLien(req) {
  const media = Media.find(req.params.id);
  if (!media || !['lien', 'video'].includes(media.type) || media.fichier) throw erreur(404, 'Ce lien n’existe plus.');
  return media;
}

// Affichent les formulaires de modification. S'il y a des erreurs, la réponse porte le numéro 422 (« à corriger »).
const formTheme = (res, theme, erreurs = []) => res.status(erreurs.length ? 422 : 200)
  .render('admin/theme', {
    theme, erreurs, couleur: theme.couleur_choisie || decrire().themes.find((t) => t.id === theme.id).couleur,
    categories: Theme.categories(), max: NOM_MAX,
  });
const formLien = (res, media, erreurs = []) => res.status(erreurs.length ? 422 : 200).render('admin/lien', { media, erreurs });

/** Un nom est pris s'il est porté par un autre thème, ou s'il l'était avant un renommage. */
const nomPris = (nom, id) => [Theme.findByNom(nom), Theme.retrouver(nom)].some((t) => t && t.id !== id);

// Lit les deux thèmes d'une relation, toujours rangés du plus petit numéro au plus grand, comme dans la base.
function relation(req) {
  const [a, b] = [req.params.a, req.params.b].map((id) => chargerTheme(id).id).sort((x, y) => x - y);
  if (a === b) throw erreur(422, 'Choisissez deux thèmes différents.');
  return [a, b];
}

// Actions appelées par routes/index.js.
module.exports = {
  index: (req, res) => page(req, res, req.params.section || 'themes'),

  // Rubrique « Visites » : totaux, pages les plus ouvertes et clics de chaque jour, sur 30 jours.
  visites(req, res) {
    const jours = Visite.parJour(30);
    const total = Visite.total();
    const somme = (n) => jours.slice(0, n).reduce((s, j) => s + j.nombre, 0);
    res.render('admin/visites', {
      sections: noms, jours, total, pages: Visite.pages(30, 20), plus: Math.max(1, ...jours.map((j) => j.nombre)),
      reperes: [['Aujourd’hui', somme(1)], ['7 derniers jours', somme(7)], ['30 derniers jours', somme(30)], ['Depuis le début', total.nombre]],
      date: (jour) => new Date(jour).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }),
    });
  },

  // Ajoute un thème, après avoir vérifié que son nom n'est pas déjà pris.
  creerTheme(req, res) {
    const nom = texte(req.body.nom, NOM_MAX).toLowerCase();
    if (!nom) return page(req, res, 'themes', ['Donnez un nom au thème.']);
    if (nomPris(nom)) return page(req, res, 'themes', [`Le thème « ${nom} » existe déjà.`]);
    Theme.create({ nom });
    res.redirect('/admin/themes');
  },

  // Affiche le formulaire d'un thème, puis (fonction suivante) enregistre les changements.
  modifierTheme: (req, res) => formTheme(res, chargerTheme(req.params.id)),

  enregistrerTheme(req, res) {
    const ancien = chargerTheme(req.params.id);
    const theme = {
      ...ancien,
      nom: texte(req.body.nom, NOM_MAX).toLowerCase(),
      categorie: texte(req.body.categorie, 40),
      couleur_choisie: req.body.personnaliser ? texte(req.body.couleur, 7).toLowerCase() : '',
    };
    const erreurs = [];
    if (!theme.nom) erreurs.push('Donnez un nom au thème.');
    else if (nomPris(theme.nom, ancien.id)) erreurs.push(`Le thème « ${theme.nom} » existe déjà.`);
    if (theme.couleur_choisie && !/^#[\da-f]{6}$/.test(theme.couleur_choisie)) erreurs.push('Choisissez une couleur valide.');
    if (erreurs.length) return formTheme(res, { ...theme, id: ancien.id }, erreurs);
    Theme.update(ancien.id, theme);
    res.redirect('/admin/themes');
  },

  // On note d'abord les fichiers du thème : une fois la ligne supprimée de la base, on ne saurait plus lesquels effacer.
  supprimerTheme(req, res) {
    const theme = chargerTheme(req.params.id);
    const images = Link.imagesDe('theme', theme.id);
    const medias = Media.fichiersDe(theme.id);
    Theme.delete(theme.id);
    effacerImages(images);
    effacerMedias(medias);
    res.redirect(retourAdmin(req) || '/admin/themes');
  },

  // Affiche le formulaire d'un lien, puis (fonction suivante) l'enregistre.
  modifierLien: (req, res) => formLien(res, chargerLien(req)),

  enregistrerLien(req, res) {
    const media = {
      ...chargerLien(req),
      titre: texte(req.body.titre, 200),
      url: texte(req.body.url, 1000),
      texte: texte(req.body.texte, 500),
    };
    const erreurs = [];
    if (!urlValide(media.url)) erreurs.push(ADRESSE_INVALIDE);
    else if (media.type === 'video' && !Media.lecteur(media.url)) {
      erreurs.push('Indiquez l’adresse d’une vidéo YouTube ou Vimeo.');
    }
    if (erreurs.length) return formLien(res, media, erreurs);
    Media.modifier(media);
    res.redirect(`/themes/${media.theme_id}#media-${media.id}`);
  },

  // Supprime un trait tracé à la main. Les traits privés d'un membre ne se voient pas ici.
  supprimerTrait(req, res) {
    const trait = Link.find(req.params.id);
    if (!trait || trait.prive) throw erreur(404, 'Ce trait n’existe plus.');
    Link.delete(trait.id);
    effacerImages([trait.image]);
    res.redirect(retourAdmin(req) || '/admin/traits');
  },

  // Une relation automatique serait recalculée à chaque fois : on ne la supprime pas, on la note comme « masquée ».
  masquerRelation(req, res) {
    db.prepare('INSERT OR IGNORE INTO relations_masquees (a, b) VALUES (?, ?)').run(...relation(req));
    res.redirect(retourAdmin(req) || '/admin/traits');
  },

  // Retire cette note : la relation revient sur la carte.
  retablirRelation(req, res) {
    db.prepare('DELETE FROM relations_masquees WHERE a = ? AND b = ?').run(...relation(req));
    res.redirect(retourAdmin(req) || '/admin/traits');
  },

  // Supprime un compte et tout ce qu'il a ajouté, sauf les œuvres, qui restent au catalogue.
  supprimerUser(req, res) {
    const user = User.find(req.params.id);
    if (!user) throw erreur(404, 'Ce compte n’existe plus.');
    if (user.id === req.user.id) throw erreur(422, 'Vous ne pouvez pas supprimer votre propre compte administrateur.');
    // Les traits d'autres membres accrochés à ses posts partent avec eux.
    const images = Post.all().filter((p) => p.user_id === user.id).flatMap((p) => Link.imagesDe('post', p.id));
    const medias = Media.fichiersDuMembre(user.id);
    effacerImages([...images, ...User.delete(user.id)]);
    effacerMedias(medias);
    res.redirect(retourAdmin(req) || '/admin/utilisateurs');
  },
};
