// Page de résultats de la recherche 🔍. Le tri et la comparaison des mots se font dans models/Recherche.js et models/mots.js.
// Ce fichier utilise :
// - escapeXML : rend un texte sans danger dans une page (il ne peut pas devenir du code) ;
// - Recherche : trouve et classe les résultats ; surligner : repère les mots à colorer ;
// - texte : nettoie la demande ; paginer : découpe une longue liste en pages.

const { escapeXML } = require('ejs');
const Recherche = require('../models/Recherche');
const { surligner } = require('../models/mots');
const { texte, paginer } = require('../middleware/contenu');

// Rubriques de la page, dans l'ordre d'affichage, puis nom donné à un résultat qui n'a pas de titre.
const SECTIONS = [
  ['theme', 'Thèmes'], ['oeuvre', 'Œuvres'], ['texte', 'Textes'], ['lien', 'Liens'], ['video', 'Vidéos'], ['son', 'Sons'],
  ['image', 'Images'], ['document', 'Documents'], ['post', 'Posts'], ['comment', 'Commentaires'], ['trait', 'Traits de la carte'],
];
const NOMS = {
  texte: 'Texte', lien: 'Lien', video: 'Vidéo', son: 'Son', image: 'Image', document: 'Document',
  comment: 'Commentaire', trait: 'Trait',
};
/** HTML d'un extrait : tout est échappé, seuls les mots trouvés sont entourés de <mark>. */
const marquer = (morceaux) => morceaux.map((m) => {
  const propre = escapeXML(m.texte);
  return m.marque ? `<mark>${propre}</mark>` : propre;
}).join('');
// Résultats montrés par rubrique dans la vue générale, et par page quand on ouvre une seule rubrique.
const APERCU = 8;
const PAR_PAGE = 40;

// Action appelée par routes/index.js.
module.exports = {
  index(req, res) {
    const q = texte(req.query.q, 100);
    const { parType, synonymes, termes } = Recherche.chercher(q, req.user);
    const type = SECTIONS.some(([t]) => t === req.query.type) ? req.query.type : '';
    const { page, pages, lignes } = paginer(parType.get(type) || [], req.query.page, PAR_PAGE);
    // Prépare un résultat : ses textes sont découpés en morceaux, pour colorer les mots trouvés.
    const presenter = (e) => ({
      ...e,
      titre: e.titre ? surligner(termes, e.titre) : [{ texte: NOMS[e.type], marque: false }],
      texte: e.texte ? surligner(termes, e.texte) : [],
      contexte: e.contexte ? surligner(termes, e.contexte) : [],
    });
    const sections = SECTIONS.filter(([t]) => parType.has(t)).map(([t, nom]) => ({ type: t, nom, total: parType.get(t).length }));
    for (const s of sections) {
      if (type && s.type !== type) continue;
      s.resultats = (type ? lignes : parType.get(s.type).slice(0, APERCU)).map(presenter);
    }
    res.render('recherche/index', {
      q, type, page, pages, sections, synonymes, marquer, total: sections.reduce((n, s) => n + s.total, 0),
      adresse: (params) => `/recherche?${new URLSearchParams({ q, ...params })}`,
    });
  },
};
