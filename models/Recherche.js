// Moteur de recherche : trouve des mots dans tout le contenu, sans tenir compte des majuscules ni des accents.
// Étapes : analyser (comprendre la demande), contenus (tout ce qui se lit), noter (donner des points), surligner (colorer).
//
// Ce fichier utilise :
// - db : la base ; Link : les traits que cette personne a le droit de voir ;
// - config/synonymes.json : les groupes de mots de sens proche et les familles (un chat est un mammifère),
//   que l'on peut compléter sans programmer.
// Les textes entre deux « / » sont des expressions régulières : des modèles qui décrivent une forme de texte.

const { db } = require('../config/database');
const Link = require('./Link');
const { groupes, familles } = require('../config/synonymes.json');

// Petits mots ignorés, et nombre maximal de mots pris en compte.
const VIDES = new Set('a au aux avec ce ces d dans de des du en et l la le les ou par pour qu que qui s sur un une'.split(' '));
const MOTS_MAX = 8;

/** Texte comparable : sans majuscule, accent ni ponctuation ; « Œdipe » devient « oedipe ». */
const plier = (s) => s.normalize('NFD').replace(/\p{M}+/gu, '').toLowerCase()
  .replace(/œ/g, 'oe').replace(/æ/g, 'ae').replace(/[^\p{L}\p{N}]/gu, ' ');
// Liste des mots d'un texte.
const mots = (s) => plier(s).split(/\s+/).filter(Boolean);
/** Enlève la marque du pluriel, sauf à des mots comme « corps », « bras » ou « dos ». */
const racine = (mot) => (mot.length > 3 && /[sx]$/.test(mot) && !/[aop]s$/.test(mot) ? mot.slice(0, -1) : mot);
// Forme simplifiée d'une expression, pour comparer.
const cle = (s) => mots(s).map(racine).join(' ');

// Synonymes prêts à comparer, puis ceux qui comptent plusieurs mots, les plus longs d'abord.
const GROUPES = groupes.map((g) => new Map(g.map((mot) => [cle(mot), mot])));
// Familles : pour chaque mot, les mots plus précis (MEMBRES) et les mots plus généraux (PARENTS). NOMS garde l'écriture d'origine.
const NOMS = new Map(GROUPES.flatMap((g) => [...g]));
const MEMBRES = new Map();
const PARENTS = new Map();
const ranger = (table, k, valeur) => table.set(k, [...(table.get(k) || []), valeur]);
for (const [general, precis] of Object.entries(familles)) {
  for (const mot of [general, ...precis]) if (!NOMS.has(cle(mot))) NOMS.set(cle(mot), mot);
  for (const mot of precis) { ranger(MEMBRES, cle(general), cle(mot)); ranger(PARENTS, cle(mot), cle(general)); }
}
const EXPRESSIONS = [...NOMS.keys()].filter((k) => k.includes(' '))
  .sort((a, b) => b.length - a.length);

/** Vrai si deux mots ne diffèrent que par leur fin : « effrayante » et « effrayant ». Cinq lettres communes au moins. */
function memeFamille(a, b) {
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  return i >= 5 && a.length - i <= 2 && b.length - i <= 2;
}
/** Mots connus qui correspondent à un mot tapé : lui-même, sinon ceux qu'il commence ou de la même famille. */
function reconnaitre(c) {
  if (NOMS.has(c)) return [c];
  if (c.length < 5) return [];
  return [...NOMS.keys()].filter((k) => !k.includes(' ') && (k.startsWith(c) || memeFamille(c, k)));
}
/** Suit une table (MEMBRES ou PARENTS) de proche en proche : animal, puis mammifère, puis chat. */
function suivre(table, departs) {
  const vus = new Set(departs);
  for (const k of vus) for (const suivant of table.get(k) || []) vus.add(suivant);
  return vus;
}
/** Mots à chercher en plus : d'abord les synonymes et les mots plus précis, puis les mots plus généraux. */
function motsProches(c) {
  const connus = reconnaitre(c);
  const synonymes = new Set(connus);
  for (const g of GROUPES) if (connus.some((k) => g.has(k))) for (const k of g.keys()) synonymes.add(k);
  const proches = suivre(MEMBRES, synonymes);
  const generaux = [...suivre(PARENTS, connus)].filter((k) => !proches.has(k));
  proches.delete(c);
  return { proches: [...proches], generaux };
}

// Un mot trouvé commence toujours après une espace ou au début du texte.
// « cheval » trouve aussi « chevaux ».
const pluriel = (c) => c.split(' ').map((m) => (m.endsWith('al') ? `${m.slice(0, -2)}(?:als?|aux)` : `${m}[sx]?`)).join(' +');
const motif = (sources) => new RegExp(`(?<![^ ])(?:${sources.join('|')})`, 'gu');

/** Découpe la demande en termes. Chaque terme a ses règles de comparaison et ses synonymes. */
function analyser(demande) {
  let reste = ` ${cle(demande)} `;
  const cles = [];
  for (const e of EXPRESSIONS) {
    if (reste.includes(` ${e} `)) { cles.push(e); reste = reste.replace(` ${e} `, ' '); }
  }
  const simples = reste.split(' ').filter(Boolean);
  const utiles = simples.filter((m) => !VIDES.has(m));
  cles.push(...(utiles.length || cles.length ? utiles : simples));
  return [...new Set(cles)].slice(0, MOTS_MAX).map((c) => {
    const { proches, generaux } = motsProches(c);
    const entier = (k) => `${pluriel(k)}(?![^ ])`;
    return {
      // Chaque règle a son poids : mot entier, début de mot (dès quatre lettres), puis synonyme ou mot plus précis, puis mot plus général.
      regles: [
        [motif([entier(c)]), 1],
        c.length > 3 && [motif([pluriel(c).replace(/\[sx\]\?$/, '')]), 0.7],
        proches.length && [motif(proches.map(entier)), 0.5],
        generaux.length && [motif(generaux.map(entier)), 0.2],
      ].filter(Boolean),
      synonymes: [...generaux, ...proches].map((k) => NOMS.get(k)),
    };
  });
}

// Vrai si le texte correspond à la règle.
const contient = (regle, texte) => { regle.lastIndex = 0; return regle.test(texte); };

/** Points d'un élément, 0 si un des termes manque. Le titre compte plus que le texte, puis que le contexte. */
function noter(termes, e) {
  const champs = [[plier(e.titre), 10], [plier(e.texte), 4], [plier(e.contexte), 1]];
  let total = 0;
  for (const t of termes) {
    let meilleur = 0;
    for (const [texte, poids] of champs) {
      for (const [regle, force] of t.regles) {
        if (poids * force > meilleur && contient(regle, texte)) meilleur = poids * force;
      }
    }
    if (!meilleur) return 0;
    total += meilleur;
  }
  return total;
}

/** Morceaux { texte, marque } d'un extrait centré sur le premier mot trouvé. */
function surligner(termes, original, longueur = 220) {
  const lettres = [...original];
  let plie = '';
  const origine = []; // position dans le texte plié -> numéro de la lettre d'origine
  lettres.forEach((lettre, i) => { for (const c of plier(lettre)) { plie += c; origine.push(i); } });
  const zones = [];
  for (const { regles } of termes) {
    for (const [regle] of regles) {
      regle.lastIndex = 0; // sinon la recherche reprendrait où la précédente s'est arrêtée
      for (const m of plie.matchAll(regle)) {
        if (m[0]) zones.push([origine[m.index], origine[m.index + m[0].length - 1] + 1]);
      }
    }
  }
  zones.sort((a, b) => a[0] - b[0]);
  const debut = zones.length && lettres.length > longueur ? Math.max(0, zones[0][0] - 60) : 0;
  const fin = Math.min(lettres.length, debut + longueur);
  const morceaux = [];
  const ajouter = (a, b, marque) => { if (b > a) morceaux.push({ texte: lettres.slice(a, b).join(''), marque }); };
  let ici = debut;
  for (const [a, b] of zones) {
    if (a >= fin || b <= ici) continue;
    ajouter(ici, Math.max(ici, a), false);
    ajouter(Math.max(ici, a), Math.min(b, fin), true);
    ici = Math.min(b, fin);
  }
  ajouter(ici, fin, false);
  if (debut > 0) morceaux.unshift({ texte: '… ', marque: false });
  if (fin < lettres.length) morceaux.push({ texte: ' …', marque: false });
  return morceaux;
}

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
  }[type]
    || (() => 'un commentaire'))();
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
  plier,
  analyser,
  noter,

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
    return { parType, synonymes: [...new Set(termes.flatMap((t) => t.synonymes))], termes };
  },
  surligner,
};
