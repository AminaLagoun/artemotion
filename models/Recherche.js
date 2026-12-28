// Moteur de recherche 🔍 : rassemble tout le contenu du site, puis garde ce qui répond à la demande.
//
// Ce fichier utilise :
// - db : la base ; Link : les traits que cette personne a le droit de voir ;
// - mots.js : compare les mots (majuscules, accents, synonymes) et donne des points.

const { db } = require('../config/database');
const Link = require('./Link');
const { analyser, noter, synonymesDe } = require('./mots');

// Réunit des textes avec un point au milieu, en sautant ceux qui sont vides.
const joindre = (...textes) => textes.filter(Boolean).join(' · ');

/** Tout ce que cette personne peut voir sur le site, sous une forme commune : { type, titre, texte, contexte, url }. */
function contenus(user) {
  const themes = new Map(db.prepare('SELECT id, nom, categorie FROM themes').all().map((t) => [t.id, t]));
  const oeuvres = new Map(db.prepare('SELECT * FROM oeuvres').all().map((o) => [o.id, { ...o, themes: [] }]));
  const classements = db.prepare('SELECT * FROM oeuvre_themes').all();
  for (const l of classements) oeuvres.get(l.oeuvre_id).themes.push(themes.get(l.theme_id).nom);
  const posts = new Map(db.prepare('SELECT * FROM posts').all().map((p) => [p.id, p]));
  // Nom et adresse de ce qui a été commenté.
  const commente = (c) => {
    if (c.post_id) return [posts.get(c.post_id).titre, `/posts/${c.post_id}`];
    if (c.oeuvre_id) return [oeuvres.get(c.oeuvre_id).titre, `/oeuvres/${c.oeuvre_id}`];
    if (c.theme_id) return [themes.get(c.theme_id).nom, `/themes/${c.theme_id}#commentaires`];
    return ['', `/?ouvrir=comment-${c.id}`];
  };
  // Nom d'un élément relié par un trait.
  const nommer = (type, id) => ({
    theme: () => themes.get(id).nom,
    oeuvre: () => oeuvres.get(id).titre,
    post: () => posts.get(id).titre,
    comment: () => 'un commentaire',
  }[type])();
  return [
    ...[...themes.values()].map((t) => ({
      type: 'theme', titre: t.nom, texte: '', contexte: t.categorie, url: `/themes/${t.id}`,
    })),
    ...[...oeuvres.values()].map((o) => ({
      type: 'oeuvre', titre: o.titre, texte: joindre(o.auteur, o.date, o.edition, o.support, o.lien, o.texte),
      contexte: o.themes.join(', '), url: `/oeuvres/${o.id}`,
    })),
    ...db.prepare('SELECT * FROM medias ORDER BY theme_id, ordre, id').all().map((m) => ({
      type: m.type, titre: m.titre, texte: joindre(m.url, m.texte), contexte: themes.get(m.theme_id).nom,
      url: `/themes/${m.theme_id}#media-${m.id}`, fichier: m.fichier, adresse: m.type === 'lien' ? m.url : '',
    })),
    ...[...posts.values()].map((p) => ({
      type: 'post', titre: p.titre, texte: joindre(p.url, p.texte), contexte: '', url: `/posts/${p.id}`,
    })),
    ...db.prepare('SELECT * FROM comments').all().map((c) => {
      const [contexte, url] = commente(c);
      return { type: 'comment', titre: '', texte: c.texte, contexte, url };
    }),
    ...Link.visibles(user).filter((l) => l.texte || l.url).map((l) => ({
      type: 'trait', titre: '', texte: joindre(l.url, l.texte), url: `/?ouvrir=${l.source_type}-${l.source_id}`,
      contexte: `${nommer(l.source_type, l.source_id)} et ${nommer(l.cible_type, l.cible_id)}`,
    })),
  ];
}

module.exports = {
  /** Résultats par type, les plus proches de la demande en premier. */
  chercher(demande, user) {
    const termes = analyser(demande);
    const parType = new Map();
    if (termes.length) {
      for (const e of contenus(user)) {
        const points = noter(termes, e);
        if (!points) continue;
        if (!parType.has(e.type)) parType.set(e.type, []);
        parType.get(e.type).push({ ...e, points });
      }
      for (const liste of parType.values()) liste.sort((a, b) => b.points - a.points);
    }
    return { parType, synonymes: synonymesDe(termes), termes };
  },
};
