// Lecture des tableaux « Auteur / Titre / Édition / Année / Support » des pages Notion.
// Utilisé par import-notion.js --carte. Ce fichier n'utilise aucun autre fichier : il ne fait que lire et trier du texte.
// Texte sans mise en forme, puis valeurs qui ne veulent rien dire (« n/a », « auteur »…).
const brut = (riche) => (riche || []).map((m) => m[0]).join('');

const INCONNU = /^(n\/?a|auteur|titre|site|reddit|forum|youtube|inconnu|tv series)$/i;

/** Retire la ponctuation d'habillage des cellules (« , Rome , »). */
function nettoyer(valeur) {
  const v = (valeur || '').replace(/<br\s*\/?>/gi, ', ').replace(/\s+/g, ' ')
    .replace(/^[\s,.;:|–-]+/, '').replace(/[\s,;:|]+$/, '').replace(/\s+\.$/, '')
    .replace(/([^.\s]{2,})\.$/, '$1').trim();
  return INCONNU.test(v) ? '' : v;
}

// Devine le support du site (Film, Livre…) d'après le mot écrit dans Notion.
const FAMILLES = [
  ['Jeu vidéo', /\bjeu/], ['Série', /s[ée]rie(?! de romans)|\btv\b/], ['BD', /^bd\b|bande dessin|manga/],
  ['Théâtre', /th[ée][âa]tre/], ['Musique', /op[ée]ra|oratorio|musi[cq]|chanson/], ['Danse', /danse|ballet/],
  ['Film', /film|cin[ée]ma|^animation|^court|docu|^doc$/], ['Peinture', /peint|^paint|canvas/], ['Photographie', /photo/],
  ['Livre', /livre|roman|po[ée]sie|article|lettre|essai|conte|nouvelle|journal|dictionnaire|revue|science-fiction|^publi|compte|comte/],
];
function support(valeur) {
  const v = (valeur || '').toLowerCase().trim();
  const trouve = /https?:/.test(v) ? null : FAMILLES.find(([, motif]) => motif.test(v));
  return trouve ? trouve[0] : null;
}

// Reconnaissent une date et une adresse web.
const DATE = /\d{3,4}/;
const url = (v) => /https?:|www\./i.test(v);

/** Date de la colonne prévue ; sans cette colonne, première année trouvée dans les autres cellules. */
function lireDate(cellule, colonnes, reste) {
  if (colonnes.date >= 0) return url(cellule) ? '' : nettoyer(cellule);
  return (reste.map((v) => /\b(1\d{3}|20\d{2})\b/.exec(v)).find(Boolean) || [''])[0];
}

// Édition, sauf si la cellule contient une adresse ou le nom d'un support.
function lireEdition(cellule, colonnes) {
  let edition = url(cellule) ? '' : nettoyer(cellule);
  if (colonnes.devine) edition = edition.replace(/,?\s*\b(1\d{3}|20\d{2})$/, '');
  const estSupport = support(edition) && edition.split(' ').length === 1;
  return estSupport ? '' : edition;
}

/** Renvoie l'œuvre d'une ligne, ou null si le titre ou l'auteur manque. */
function lireLigne(cellules, colonnes) {
  const cellule = (nom) => cellules[colonnes[nom]] || '';
  const plusieursLignes = (cellule('titre').trim().match(/\n/g) || []).length > 1;
  if (url(cellule('titre')) || url(cellule('auteur')) || plusieursLignes) return null;
  const titre = nettoyer(cellule('titre'));
  const auteur = nettoyer(cellule('auteur'));
  if (titre.length < 2 || auteur.length < 2) return null;

  const reste = cellules.filter((v, i) => i !== colonnes.titre && i !== colonnes.auteur && !url(v));
  const date = lireDate(cellule('date'), colonnes, reste);
  const genre = support(cellule('support')) || reste.map(support).find(Boolean) || null;
  if (colonnes.devine && !date && !genre) return null;
  return {
    titre: titre.slice(0, 200),
    auteur: auteur.slice(0, 200),
    edition: lireEdition(cellule('edition'), colonnes).slice(0, 200),
    date: DATE.test(date) ? date.slice(0, 40) : 'date inconnue',
    support: genre || 'Autre',
  };
}

// Repère les colonnes grâce à l'en-tête, puis lit chaque ligne.
function lireTableau(lignes) {
  const entetes = (lignes[0] || []).map((e) => e.trim().toLowerCase());
  const cherche = (motif) => entetes.findIndex((e) => motif.test(e));
  if (cherche(/^auteur/) >= 0) {
    const titre = cherche(/^titre/);
    const colonnes = {
      auteur: cherche(/^auteur/), titre: titre < 0 ? 1 : titre, edition: cherche(/^[ée]dition/),
      date: cherche(/^ann[ée]e/), support: cherche(/^support/),
    };
    return lignes.slice(1).map((l) => [l, lireLigne(l, colonnes)]);
  }
  // Tableau sans en-tête : même ordre de colonnes, à condition de reconnaître une année ou un support.
  if (entetes.length < 4 || entetes[0] === 'concept') return [];
  const colonnes = { auteur: 0, titre: 1, edition: 2, date: -1, support: -1, devine: true };
  return lignes.map((l) => [l, lireLigne(l, colonnes)]);
}

/** Toutes les œuvres d'une page, et le nombre de lignes remplies mais inutilisables. */
function lireOeuvres(pageId, blocs) {
  const oeuvres = [];
  let ecartees = 0;
  const vus = new Set();
  (function visiter(id) {
    const b = blocs[id];
    if (!b || vus.has(id) || b.alive === false) return;
    vus.add(id);
    if (b.type === 'table') {
      const colonnes = (b.format || {}).table_block_column_order || [];
      const lignes = (b.content || []).map((l) => colonnes.map((c) => brut(((blocs[l] || {}).properties || {})[c])));
      for (const [ligne, oeuvre] of lireTableau(lignes)) {
        if (oeuvre) oeuvres.push(oeuvre);
        else if (ligne.some((v) => nettoyer(v))) ecartees++;
      }
    }
    (b.content || []).forEach(visiter);
  }(pageId));
  return { oeuvres, ecartees };
}

// Forme simplifiée d'un texte, pour comparer deux titres.
const cle = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\d]+/gu, ' ').trim();

/** Même œuvre : même titre, et auteur compatible (« Dolan », « Xavier Dolan ») ou titre assez long. */
function memeOeuvre(a, b) {
  const titre = cle(a.titre);
  if (!titre || titre !== cle(b.titre)) return false;
  const [court, long] = [cle(a.auteur).split(' '), cle(b.auteur).split(' ')].sort((x, y) => x.length - y.length);
  return titre.length >= 12 || court.every((mot) => long.includes(mot));
}

module.exports = { lireOeuvres, memeOeuvre };
