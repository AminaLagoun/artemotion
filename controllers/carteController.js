// La carte : sa page, ses données, les déplacements et les traits.
// Le dessin lui-même se fait dans le navigateur, avec public/js/carte.js.
//
// Ce fichier utilise :
// - decrire (Hierarchie) : les thèmes avec leur taille, leur couleur et leurs relations ;
// - Oeuvre, Post, Comment, Link : les autres éléments de la carte ;
// - position : lit et change les places ;
// - lireContenu, imageAGarder : lisent le texte, le lien ou l'image accrochés à un trait ;
// - effacerImages : efface l'image d'un trait supprimé.
// Chaque élément a une « clé », par exemple theme-12 ou post-3 : son type et son numéro.

const { decrire } = require('../models/Hierarchie');
const Oeuvre = require('../models/Oeuvre');
const Post = require('../models/Post');
const Comment = require('../models/Comment');
const Link = require('../models/Link');
const position = require('../models/position');
const { erreur, estAdmin, estProprietaire } = require('../middleware/auth');
const { lireContenu, imageAGarder } = require('../middleware/contenu');
const { effacerImages } = require('../middleware/fichiers');

/** Clé de l'élément commenté, ou null. */
function cleParent(c) {
  if (c.post_id) return `post-${c.post_id}`;
  if (c.oeuvre_id) return `oeuvre-${c.oeuvre_id}`;
  return c.theme_id ? `theme-${c.theme_id}` : null;
}

// Traits autorisés, l'élément qui n'est pas un thème toujours en premier.
const PAIRES = ['theme>theme', 'post>theme', 'comment>theme', 'comment>oeuvre'];

// Cette personne peut-elle déplacer cet élément ?
function deplacable(user, type, ligne) {
  if (type === 'theme') return Boolean(user); // un membre ne déplace les thèmes que pour lui
  if (type === 'oeuvre') return estProprietaire(user, ligne) || estAdmin(user);
  return estProprietaire(user, ligne);
}

// Découpe une clé comme « post-3 » et retrouve l'élément dans la base.
function lireCle(cle) {
  const [, type, id] = /^(theme|oeuvre|post|comment)-(\d+)$/.exec(String(cle)) || [];
  const ligne = type && position.trouver(type, Number(id));
  if (!ligne) throw erreur(404, 'Un des éléments à relier n’existe plus.');
  return { type, id: ligne.id, ligne };
}

// Actions appelées par routes/index.js.
module.exports = {
  // Page d'accueil : la carte et ses filtres.
  accueil: (req, res) => res.render('home/index', {
    // Les filtres suivent l'ordre d'importance : émotions, puis thèmes les plus fournis.
    themes: decrire().themes.sort((a, b) => b.emotion - a.emotion || b.contenus - a.contenus),
  }),

  // Envoie toute la carte au navigateur, en JSON (des données, pas une page) :
  // `noeuds` (les éléments), `relations` (traits automatiques) et `traits` (tracés à la main).
  donnees(req, res) {
    const noeud = (type, l, reste) => ({
      cle: `${type}-${l.id}`, type, x: l.x, y: l.y, deplacable: deplacable(req.user, type, l), ...reste,
    });
    const { themes, relations } = decrire();
    // Places choisies par ce membre pour lui seul ; elles remplacent les places communes.
    const places = req.user && !estAdmin(req.user) ? position.personnelles(req.user.id) : new Map();
    res.json({
      personnelle: places.size > 0,
      noeuds: [
        ...themes.map((t) => noeud('theme', { ...t, ...places.get(t.id) }, {
          titre: t.nom, couleur: t.couleur, niveau: t.niveau, discret: t.discret, police: t.police, lignes: t.lignes,
          dans: t.parent ? `theme-${t.parent}` : null, fixe: Boolean(t.silhouette),
          frise: t.frise && t.frise.map((e) => ({ ...e, themes: e.themes.map((id) => `theme-${id}`) })),
        })),
        ...Oeuvre.all().map((o) => noeud('oeuvre', o, {
          titre: o.titre, auteur: o.auteur, date: o.date, support: o.support,
          themes: o.themes.map((t) => `theme-${t.id}`),
        })),
        ...Post.all().map((p) => noeud('post', p, {
          titre: p.titre, auteur: p.pseudo, contenu: p.type, texte: p.texte, url: p.url, image: p.image,
          themes: p.themes.map((t) => `theme-${t.id}`),
        })),
        ...Comment.all().map((c) => noeud('comment', c, {
          texte: c.texte, auteur: c.pseudo,
          parent: cleParent(c),
        })),
      ],
      silhouette: themes.some((t) => t.silhouette),
      relations: relations.map((r) => ({ a: `theme-${r.a}`, b: `theme-${r.b}` })),
      traits: Link.visibles(req.user).map((l) => ({
        id: l.id, source: `${l.source_type}-${l.source_id}`, cible: `${l.cible_type}-${l.cible_id}`,
        type: l.type, texte: l.texte, url: l.url, image: l.image, auteur: l.pseudo, prive: Boolean(l.prive),
        supprimable: estProprietaire(req.user, l) || estAdmin(req.user),
      })),
    });
  },

  // Enregistre la nouvelle place : pour tout le monde si c'est un administrateur, sinon pour ce membre seulement.
  deplacer(req, res) {
    const { type, id, ligne } = lireCle(req.body.cle);
    const { x, y } = req.body;
    if (!deplacable(req.user, type, ligne)) throw erreur(403, 'Vous ne pouvez déplacer que vos propres éléments.');
    if (![x, y].every((v) => Number.isFinite(v) && Math.abs(v) <= 20000)) throw erreur(422, 'Position invalide.');
    if (type === 'theme' && !estAdmin(req.user)) position.deplacerPourMembre(req.user.id, id, x, y);
    else position.deplacer(type, id, x, y);
    res.sendStatus(204);
  },

  /** Un membre retrouve les places communes des thèmes. */
  retablirPositions(req, res) {
    position.oublierPersonnelles(req.user.id);
    res.sendStatus(204);
  },

  // Relie deux éléments. On accepte les deux sens, on vérifie les droits, puis on enregistre.
  creerTrait(req, res) {
    let source = lireCle(req.body.source);
    let cible = lireCle(req.body.cible);
    if (!PAIRES.includes(`${source.type}>${cible.type}`)) [source, cible] = [cible, source];
    if (!PAIRES.includes(`${source.type}>${cible.type}`)) {
      throw erreur(422, 'Reliez deux thèmes, un post et un thème, ou un commentaire et un thème ou une œuvre.');
    }
    if (source.type === cible.type && source.id === cible.id) throw erreur(422, 'Choisissez deux éléments différents.');
    if (source.type !== 'theme' && !estProprietaire(req.user, source.ligne)) {
      throw erreur(403, 'Vous ne pouvez relier que vos propres posts et commentaires.');
    }
    const { contenu, fichier, erreurs } = lireContenu(req, { types: ['aucun', 'texte', 'lien', 'image'] });
    if (erreurs.length) throw erreur(422, erreurs.join(' '));
    const id = Link.create({
      ...contenu,
      image: imageAGarder(contenu, fichier),
      user_id: req.user.id,
      source_type: source.type, source_id: source.id,
      cible_type: cible.type, cible_id: cible.id,
    });
    res.status(201).json({ id });
  },

  // Supprime un trait : seulement par la personne qui l'a tracé, ou par un administrateur.
  supprimerTrait(req, res) {
    const trait = Link.find(req.params.id);
    if (!trait || (trait.prive && !estProprietaire(req.user, trait))) throw erreur(404, 'Ce trait n’existe plus.');
    if (!estProprietaire(req.user, trait) && !estAdmin(req.user)) {
      throw erreur(403, 'Vous ne pouvez supprimer que vos propres traits.');
    }
    Link.delete(trait.id);
    effacerImages([trait.image]);
    res.sendStatus(204);
  },
};
