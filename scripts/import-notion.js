// Copie des pages de la base Notion publique vers le site : une page devient un thème, ses blocs des médias.
// Usage : npm run import-notion                          (liste les pages)
//         npm run import-notion -- visage melancolie     (importe ces pages)
//         npm run import-notion -- --tout                (importe tout)
//         npm run import-notion -- --carte               (œuvres des tableaux de toutes les pages, sans fichiers,
//                                                         puis redispose toute la carte)
// Relançable : les fichiers déjà copiés ne sont pas retéléchargés, rien n'est dupliqué.
// Un média retiré de Notion reste sur le site.
// Ce script lit Notion, il n'y change jamais rien.
// Il utilise https (lire Notion), fs et path (écrire les fichiers) et pipeline (copier un gros fichier petit à petit).
// Un « bloc » est un morceau de page Notion : paragraphe, image, tableau…
const fs = require('fs');
const https = require('https');
const path = require('path');
const { pipeline } = require('stream/promises');

// Adresse et identifiants de la base Notion publique, et nombre de téléchargements en même temps.
const SITE = 'https://mina-collaboration.notion.site';
const ESPACE = 'f6bac6ac-9eed-4e76-a6d7-b08623ebce80';
const COLLECTION = '4d579219-35cf-4a30-a51e-d053affaf0b2';
const VUE = '9b0b0eae-5c7f-46df-bafa-280b9afb9740';
const PROP_TAGS = 'aA]v';
const PARALLELE = 6;

// Petits outils : texte sans mise en forme, nom simplifié, attente, et données sorties de leur emballage Notion.
const brut = (riche) => (riche || []).map((m) => m[0]).join('');
const normaliser = (nom) => nom.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();
const pause = (ms) => new Promise((ok) => { setTimeout(ok, ms); });
const deplier = (e) => (e && e.value && e.value.value) || (e && e.value);

// Demande une adresse et suit les redirections. Renvoie la réponse, ou une erreur après 60 secondes sans nouvelles.
function requete(url, { corps, redirections = 5 } = {}) {
  return new Promise((ok, ko) => {
    const req = https.request(url, {
      method: corps ? 'POST' : 'GET', headers: corps ? { 'Content-Type': 'application/json' } : {},
    }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && redirections) {
        res.resume();
        return ok(requete(new URL(res.headers.location, url).href, { redirections: redirections - 1 }));
      }
      if (res.statusCode !== 200) {
        res.resume();
        return ko(new Error(`réponse ${res.statusCode}`));
      }
      ok(res);
    });
    req.setTimeout(60000, () => req.destroy(new Error('délai dépassé')));
    req.on('error', ko);
    req.end(corps && JSON.stringify(corps));
  });
}

// Tente une action trois fois, avec une pause de plus en plus longue entre deux essais.
async function essayer(action) {
  for (let essai = 1; ; essai++) {
    try { return await action(); } catch (e) {
      if (essai === 3) throw e;
      await pause(essai * 2000);
    }
  }
}

// Pose une question à Notion et renvoie sa réponse.
const api = (nom, corps) => essayer(async () => {
  const res = await requete(`${SITE}/api/v3/${nom}`, { corps });
  const morceaux = [];
  for await (const m of res) morceaux.push(m);
  const json = JSON.parse(Buffer.concat(morceaux).toString('utf8'));
  if (!json.recordMap) throw new Error(`réponse Notion inattendue (${nom})`);
  return json;
});

// Toutes les pages de la base Notion : identifiant, nom et catégorie.
async function listerPages() {
  const rep = await api('queryCollection', {
    source: { type: 'collection', id: COLLECTION, spaceId: ESPACE },
    collectionView: { id: VUE, spaceId: ESPACE },
    loader: {
      type: 'reducer', reducers: { r: { type: 'results', limit: 1000 } },
      sort: [], searchQuery: '', userTimeZone: 'Europe/Paris',
    },
  });
  return rep.result.reducerResults.r.blockIds.map((id) => deplier(rep.recordMap.block[id])).filter(Boolean)
    .map((b) => ({
      id: b.id,
      nom: normaliser(brut((b.properties || {}).title)),
      categorie: brut((b.properties || {})[PROP_TAGS]).split(',')[0].trim(),
    }))
    .filter((p) => p.nom);
}

/** Charge tous les blocs d'une page, y compris ceux de ses sous-pages. */
async function chargerPage(id, blocs = {}) {
  let cursor = { stack: [] };
  for (let n = 0; n === 0 || cursor.stack.length; n++) {
    const rep = await api('loadPageChunk', { pageId: id, limit: 100, cursor, chunkNumber: n, verticalColumns: false });
    for (const [cle, b] of Object.entries(rep.recordMap.block || {})) blocs[cle] = deplier(b);
    cursor = rep.cursor;
  }
  const vus = new Set();
  const sousPages = [];
  (function chercher(cle) {
    const b = blocs[cle];
    if (!b || vus.has(cle)) return;
    vus.add(cle);
    for (const enfant of b.content || []) {
      const e = blocs[enfant];
      if (e && e.type === 'page' && (e.content || []).some((c) => !blocs[c])) sousPages.push(enfant);
      else chercher(enfant);
    }
  }(id));
  for (const s of sousPages) await chargerPage(s, blocs);
  return blocs;
}

// Reconnaissent une adresse web, un fichier hébergé par Notion, et le nom d'un fichier dans son adresse.
const estHttp = (s) => /^https?:\/\//i.test(s);
const estFichierNotion = (s) => /^attachment:/.test(s) || /secure\.notion-static|prod-files-secure/.test(s);
const nomDe = (source) => decodeURIComponent(source.split('?')[0].split(/[/:]/).pop().replace(/%(?![\da-f]{2})/gi, '%25'));

/** Titre lisible, vide pour les noms sans intérêt (« Untitled », « image.png »). */
function titreFichier(nom) {
  const t = nom.replace(/\.[a-z\d]{1,5}$/i, '').trim();
  return /^(untitled|image|sans titre)?$/i.test(t) ? '' : t.slice(0, 200);
}

/** Texte d'un bloc ; l'adresse d'un lien est ajoutée quand le texte ne la montre pas. */
const texteRiche = (riche) => (riche || []).map(([t, styles]) => {
  const lien = (styles || []).find((s) => s[0] === 'a' && estHttp(s[1] || ''));
  return lien && !estHttp(t.trim()) ? `${t} (${lien[1]})` : t;
}).join('');

// Chargé à la demande : ouvrir la base n'est pas nécessaire pour lire Notion.
const lecteurVideo = (url) => require('../models/Media').lecteur(url);

// Correspondance entre les blocs de Notion et les types de médias du site, puis familles de blocs traitées pareil.
const TYPES_FICHIERS = { image: 'image', audio: 'son', video: 'video', file: 'document', pdf: 'document' };
const INTEGRATIONS = ['embed', 'bookmark', 'external_object_instance', 'drive', 'tweet', 'figma', 'maps'];
const LISTES = ['bulleted_list', 'numbered_list', 'to_do'];
const SANS_CONTENU = ['text', 'divider', 'page'];

/** Reçoit les médias d'une page, dans l'ordre. Les paragraphes qui se suivent forment un seul texte. */
function creerRecueil() {
  const medias = [];
  const liens = new Set();
  let enCours = null; // texte auquel ajouter les prochaines lignes
  const commencerTexte = (id, titre) => {
    enCours = { notion_id: id, type: 'texte', titre, texte: '' };
    medias.push(enCours);
  };
  const ajouter = (m) => { enCours = null; medias.push(m); };
  return {
    medias,
    ajouter,
    titrer: (id, titre) => commencerTexte(id, titre.slice(0, 200)),
    ecrire(id, ligne) {
      if (!enCours) commencerTexte(id, '');
      enCours.texte += (enCours.texte && '\n') + ligne;
    },
    lien(id, url, titre = '', texte = '') {
      if (!estHttp(url) || liens.has(url)) return;
      liens.add(url);
      ajouter({ notion_id: id, type: 'lien', url, titre: titre.slice(0, 200), texte: texte.slice(0, 500) });
    },
  };
}

/** Image, son, vidéo ou document. Une vidéo en ligne garde son adresse ; le reste sera téléchargé. */
function convertirFichier(recueil, id, b) {
  const p = b.properties || {};
  const source = brut(p.source);
  if (!source) return;
  const type = TYPES_FICHIERS[b.type];
  if (type === 'video' && estHttp(source) && !estFichierNotion(source)) {
    if (lecteurVideo(source)) recueil.ajouter({ notion_id: id, type, url: source });
    else recueil.lien(id, source, (b.format || {}).link_title || 'Vidéo');
    return;
  }
  const nom = brut(p.title) || nomDe(source);
  const [, ext] = /\.([a-z\d]{1,5})$/i.exec(nomDe(source)) || /\.([a-z\d]{1,5})$/i.exec(nom) || [];
  recueil.ajouter({
    notion_id: id, type, titre: type === 'document' ? nom.slice(0, 200) : titreFichier(nom),
    source, ext: ext ? `.${ext.toLowerCase()}` : '',
  });
}

/** Contenu d'un autre site : une vidéo si on sait la lire, sinon un lien. */
function convertirIntegration(recueil, id, b) {
  const p = b.properties || {};
  const f = b.format || {};
  const url = brut(p.link) || brut(p.source) || f.original_url || f.uri || '';
  if (lecteurVideo(url)) recueil.ajouter({ notion_id: id, type: 'video', url });
  else if (url) recueil.lien(id, url, brut(p.title) || f.link_title || '', brut(p.description));
}

// Tableau : chaque ligne devient une ligne de texte, avec les cellules séparées par « | ».
function convertirTableau(recueil, id, b, blocs) {
  const colonnes = (b.format || {}).table_block_column_order || [];
  for (const ligne of b.content || []) {
    const cellules = colonnes.map((c) => brut(((blocs[ligne] || {}).properties || {})[c]).trim());
    if (cellules.some(Boolean)) recueil.ecrire(id, cellules.map((c) => c || '–').join(' | '));
  }
}

/** Transforme les blocs d'une page en médias, dans l'ordre de la page. */
function convertir(pageId, blocs) {
  const recueil = creerRecueil();
  const ignores = {};
  const vus = new Set();
  const ignorer = (raison) => { ignores[raison] = (ignores[raison] || 0) + 1; };

  // Texte ordinaire. S'il ne contient qu'une adresse, il devient un lien.
  function convertirTexte(id, b, texte, retrait) {
    if (id !== pageId && texte) {
      if (/^https?:\/\/\S+$/i.test(texte)) recueil.lien(id, texte);
      else recueil.ecrire(id, retrait + texte);
    } else if (!b.content && !SANS_CONTENU.includes(b.type)) ignorer(b.type);
  }

  // Choisit la bonne conversion selon le type du bloc.
  function convertirBloc(id, b, retrait) {
    const texte = texteRiche((b.properties || {}).title).trim();
    if (TYPES_FICHIERS[b.type]) convertirFichier(recueil, id, b);
    else if (INTEGRATIONS.includes(b.type)) convertirIntegration(recueil, id, b);
    else if (/header$/.test(b.type) || (b.type === 'page' && id !== pageId)) {
      if (texte) recueil.titrer(id, texte);
    } else if (b.type === 'table') {
      convertirTableau(recueil, id, b, blocs);
      b.content?.forEach((ligne) => vus.add(ligne)); // déjà lues
    } else if (LISTES.includes(b.type)) {
      if (texte) recueil.ecrire(id, `${retrait}• ${texte}`);
    } else convertirTexte(id, b, texte, retrait);
  }

  // Parcourt un bloc, puis ceux qu'il contient. `retrait` décale les listes imbriquées.
  function visiter(id, retrait = '') {
    if (vus.has(id)) return;
    vus.add(id);
    const b = blocs[id];
    if (!b) { ignorer('introuvable'); return; }
    if (b.alive === false) return;
    convertirBloc(id, b, retrait);
    const suite = LISTES.includes(b.type) ? `${retrait}   ` : retrait;
    for (const enfant of b.content || []) visiter(enfant, suite);
  }

  visiter(pageId);
  for (const [cle, valeur] of Object.entries((blocs[pageId] || {}).properties || {})) {
    const url = brut(valeur).trim();
    if (cle !== 'title' && estHttp(url)) {
      recueil.lien(`${pageId}:${cle}`, url, /drive\.google\.com/.test(url) ? 'Dossier Google Drive' : '');
    }
  }
  return { medias: recueil.medias.filter((m) => m.type !== 'texte' || m.texte || m.titre), ignores };
}

// Extension du fichier selon le type annoncé par le serveur.
const EXT_PAR_TYPE = {
  'image/jpeg': '.jpg', 'image/png': '.png', 'image/gif': '.gif', 'image/webp': '.webp', 'image/avif': '.avif',
  'audio/mpeg': '.mp3', 'audio/mp4': '.m4a', 'audio/wav': '.wav', 'audio/x-wav': '.wav', 'application/pdf': '.pdf',
};

/** Copie un fichier dans data/medias. Renvoie son nom ; un fichier partiel n'est jamais conservé. */
async function telecharger(m, dossier, existants) {
  if (existants.has(m.notion_id)) return existants.get(m.notion_id);
  const donnees = /^data:(image\/[a-z]+);base64,(.+)$/s.exec(m.source);
  if (donnees) {
    const nom = m.notion_id + (EXT_PAR_TYPE[donnees[1]] || '.bin');
    fs.writeFileSync(path.join(dossier, nom), Buffer.from(donnees[2], 'base64'));
    return nom;
  }
  const adresse = (route) => (!estFichierNotion(m.source) && route === 'signed' ? m.source
    : `${SITE}/${route}/${encodeURIComponent(m.source)}?table=block&id=${m.notion_id}&spaceId=${ESPACE}&cache=v2`);
  const copier = (route) => essayer(async () => {
    const res = await requete(adresse(route));
    const mime = (res.headers['content-type'] || '').split(';')[0];
    if (mime === 'text/html' && !/^\.html?$/.test(m.ext)) {
      res.destroy();
      throw new Error('page HTML reçue au lieu du fichier');
    }
    const nom = m.notion_id + (EXT_PAR_TYPE[mime] || m.ext || '.bin');
    const partiel = path.join(dossier, `${nom}.partiel`);
    try {
      await pipeline(res, fs.createWriteStream(partiel));
      const attendu = Number(res.headers['content-length']);
      if (attendu && fs.statSync(partiel).size !== attendu) throw new Error('fichier incomplet');
      fs.renameSync(partiel, path.join(dossier, nom));
    } catch (e) {
      fs.rmSync(partiel, { force: true });
      throw e;
    }
    return nom;
  });
  // Le convertisseur d'images de Notion refuse certains fichiers : on prend alors l'original.
  return m.type === 'image' ? copier('image').catch(() => copier('signed')) : copier('signed');
}

// Importe un thème : convertit ses pages, télécharge les fichiers, puis enregistre le tout dans la base.
// Un fichier qui échoue est signalé, les autres sont gardés.
async function importer(nom, pages) {
  const { DOSSIER_MEDIAS } = require('../config/database');
  const Theme = require('../models/Theme');
  const Media = require('../models/Media');

  const medias = [];
  for (const page of pages) {
    const r = convertir(page.id, await chargerPage(page.id));
    medias.push(...r.medias);
    if (Object.keys(r.ignores).length) console.log(`  ${nom} : blocs ignorés`, r.ignores);
  }

  if (!medias.length && !Theme.retrouver(nom)) {
    console.log(`${nom} : page vide, ignorée`);
    return 0;
  }

  const complet = (f) => !f.endsWith('.partiel') && fs.statSync(path.join(DOSSIER_MEDIAS, f)).size;
  const existants = new Map(fs.readdirSync(DOSSIER_MEDIAS).filter(complet)
    .map((f) => [path.parse(f).name, f]));
  const file = medias.filter((m) => m.source);
  const echecs = new Set();
  const vides = new Set();
  let faits = 0;
  await Promise.all(Array.from({ length: PARALLELE }, async () => {
    for (let m = file.shift(); m; m = file.shift()) {
      try {
        m.fichier = await telecharger(m, DOSSIER_MEDIAS, existants);
        if (!fs.statSync(path.join(DOSSIER_MEDIAS, m.fichier)).size) {
          fs.rmSync(path.join(DOSSIER_MEDIAS, m.fichier));
          vides.add(m);
          console.log(`  ignoré, vide dans Notion : ${m.titre || m.notion_id}`);
        }
      } catch (e) {
        echecs.add(m);
        console.error(`  échec : ${m.titre || m.notion_id} (${e.message})`);
      }
      if (++faits % 25 === 0) console.log(`  ${nom} : ${faits} fichiers traités, ${file.length} en attente`);
    }
  }));

  const { categorie } = pages[0];
  const existant = Theme.retrouver(nom);
  const id = existant ? existant.id : Theme.create({ nom, categorie });
  if (existant && !existant.categorie) Theme.classer(id, categorie);
  const gardes = medias.filter((m) => !echecs.has(m) && !vides.has(m));
  Media.importer(id, gardes.map((m, ordre) => ({ ...m, ordre })));

  const bilan = {};
  for (const m of gardes) bilan[m.type] = (bilan[m.type] || 0) + 1;
  console.log(`${nom} (/themes/${id}) :`, bilan, echecs.size ? `${echecs.size} échec(s)` : 'aucun échec');
  return echecs.size;
}

/** Crée les œuvres des tableaux Notion, reliées à leurs thèmes, puis redispose la carte. */
async function regenererCarte(themes) {
  const { lireOeuvres, memeOeuvre } = require('./oeuvres-notion');
  const pages = [...themes].flatMap(([nom, liste]) => liste.map((p) => ({ ...p, nom })));
  const file = [...pages];
  await Promise.all(Array.from({ length: PARALLELE }, async () => {
    for (let p = file.shift(); p; p = file.shift()) Object.assign(p, lireOeuvres(p.id, await chargerPage(p.id)));
  }));

  require('../app');
  const { db } = require('../config/database');
  const Theme = require('../models/Theme');
  const Oeuvre = require('../models/Oeuvre');
  const bilan = { lignes: 0, ecartees: 0, creees: 0, themes: 0 };
  db.transaction(() => {
    const connues = Oeuvre.all();
    for (const page of pages) {
      bilan.ecartees += page.ecartees;
      if (!page.oeuvres.length) continue;
      let theme = Theme.retrouver(page.nom);
      if (!theme) {
        theme = { id: Theme.create({ nom: page.nom, categorie: page.categorie }) };
        bilan.themes++;
      } else if (!theme.categorie) Theme.classer(theme.id, page.categorie);
      for (const o of page.oeuvres) {
        bilan.lignes++;
        const connue = connues.find((c) => memeOeuvre(c, o));
        if (connue) Oeuvre.ajouterThemes(connue.id, [theme.id]);
        else {
          connues.push({ ...o, id: Oeuvre.create({ ...o, themes: [theme.id], user_id: null }) });
          bilan.creees++;
        }
      }
    }
    require('../models/disposition')();
  })();
  console.log(`${bilan.creees} œuvres et ${bilan.themes} thèmes créés, à partir de ${bilan.lignes} lignes ; `
    + `${bilan.ecartees} lignes écartées (sans titre ou sans auteur).`);
}

// Point de départ : comprend la commande écrite, puis liste, importe, ou refait la carte.
async function principal() {
  const demandes = process.argv.slice(2);
  const themes = new Map();
  for (const p of await listerPages()) themes.set(p.nom, [...(themes.get(p.nom) || []), p]);

  if (!demandes.length) {
    for (const [nom, [p]] of themes) console.log(`${nom}  [${p.categorie}]`);
    return;
  }
  if (demandes.includes('--carte')) return regenererCarte(themes);
  const noms = demandes.includes('--tout') ? [...themes.keys()] : [...new Set(demandes.map(normaliser))];
  const inconnus = noms.filter((n) => !themes.has(n));
  if (inconnus.length) throw new Error(`Pages introuvables dans Notion : ${inconnus.join(', ')}`);

  require('../app'); // crée la base et ses données de départ au besoin
  let echecs = 0;
  for (const [i, nom] of noms.entries()) {
    if (noms.length > 1) console.log(`[${i + 1}/${noms.length}] ${nom}`);
    try { echecs += await importer(nom, themes.get(nom)); } catch (e) {
      echecs++;
      console.error(`  échec de la page ${nom} : ${e.message}`);
    }
  }
  if (echecs) {
    console.error(`${echecs} échec(s) : relancez la même commande pour réessayer.`);
    process.exitCode = 1;
  }
}

// Ne s'exécute que si on lance ce fichier directement, pas quand les tests l'utilisent.
if (require.main === module) principal().catch((e) => { console.error(e.message); process.exitCode = 1; });

module.exports = { convertir };
