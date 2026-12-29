// Médias des thèmes : images, vidéos, sons, documents, textes et liens.
// La base ne garde que le nom du fichier ; le fichier lui-même est dans data/medias/.
// Ce fichier utilise db, la base de données.

const { db } = require('../config/database');

// Adresse du lecteur Vimeo, à partir du numéro de la vidéo.
function lecteurVimeo(u) {
  const [, id] = /^\/(\d+)/.exec(u.pathname) || [];
  return id ? `https://player.vimeo.com/video/${id}` : null;
}

// Adresse du lecteur YouTube sans cookies publicitaires. `debut` garde le moment choisi dans le lien (t=90).
function lecteurYoutube(u, id) {
  if (!/^[\w-]{11}$/.test(id || '')) return null;
  const debut = parseInt(u.searchParams.get('t') || u.searchParams.get('start'), 10);
  return `https://www.youtube-nocookie.com/embed/${id}${debut ? `?start=${debut}` : ''}`;
}

/** Adresse du lecteur intégré pour YouTube et Vimeo, sinon null. */
function lecteur(adresse) {
  let u;
  try { u = new URL(adresse); } catch { return null; }
  switch (u.hostname.replace(/^(www|m)\./, '')) {
    case 'vimeo.com': return lecteurVimeo(u);
    case 'youtu.be': return lecteurYoutube(u, u.pathname.slice(1));
    case 'youtube.com':
    case 'youtube-nocookie.com':
      return lecteurYoutube(u, u.searchParams.get('v') || (/^\/(?:embed|shorts|live)\/([^/]+)/.exec(u.pathname) || [])[1]);
    default: return null;
  }
}

module.exports = {
  lecteur,

  // Un seul média, d'après son numéro.
  find: (id) => db.prepare('SELECT * FROM medias WHERE id = ?').get(id),

  // Médias d'un thème : d'abord ceux venus de Notion, puis ceux des membres. Les vidéos reçoivent leur lecteur.
  duTheme: (id) => db.prepare(`SELECT m.*, u.pseudo FROM medias m LEFT JOIN users u ON u.id = m.user_id
    WHERE m.theme_id = ? ORDER BY m.user_id IS NOT NULL, m.ordre, m.id`).all(id)
    .map((m) => ({ ...m, lecteur: m.type === 'video' ? lecteur(m.url) : null })),

  /** Liens et vidéos en ligne, avec le nom de leur thème. */
  adresses: () => db.prepare(`SELECT m.*, t.nom AS theme FROM medias m JOIN themes t ON t.id = m.theme_id
    WHERE m.type IN ('lien', 'video') AND m.fichier = '' ORDER BY t.nom, m.ordre, m.id`).all(),

  // Change le titre, l'adresse et le texte d'un lien.
  modifier: (m) => db.prepare('UPDATE medias SET titre = ?, url = ?, texte = ? WHERE id = ?').run(m.titre, m.url, m.texte, m.id),

  // Nombre de médias d'un thème.
  compter: (id) => db.prepare('SELECT COUNT(*) n FROM medias WHERE theme_id = ?').get(id).n,

  /** Premières images d'un thème, dans l'ordre de sa page, et leur nombre total. */
  images(id, max) {
    const toutes = db.prepare(`SELECT id, titre, fichier FROM medias WHERE theme_id = ? AND type = 'image' AND fichier <> ''
      ORDER BY user_id IS NOT NULL, ordre, id`).all(id);
    return { images: toutes.slice(0, max), nombreImages: toutes.length };
  },

  /** Dossiers Google Drive liés à un thème, chacun une seule fois. */
  dossiersDrive(id) {
    const vus = new Map();
    for (const { url } of db.prepare("SELECT url FROM medias WHERE theme_id = ? AND type = 'lien' ORDER BY ordre, id").all(id)) {
      const [, dossier] = /^https:\/\/drive\.google\.com\/drive\/(?:u\/\d\/)?folders\/([\w-]+)/.exec(url) || [];
      if (dossier && !vus.has(dossier)) vus.set(dossier, url);
    }
    return [...vus.values()];
  },

  // Noms des fichiers d'un thème, puis d'un membre : à effacer du disque quand on supprime l'un ou l'autre.
  fichiersDe: (id) => db.prepare("SELECT fichier FROM medias WHERE theme_id = ? AND fichier <> ''")
    .all(id).map((m) => m.fichier),

  fichiersDuMembre: (id) => db.prepare("SELECT fichier FROM medias WHERE user_id = ? AND fichier <> ''")
    .all(id).map((m) => m.fichier),

  // Enregistre un média et renvoie son numéro.
  create: (m) => db.prepare(`
    INSERT INTO medias (theme_id, user_id, type, titre, texte, url, fichier)
    VALUES (@theme_id, @user_id, @type, @titre, @texte, @url, @fichier)`).run(m).lastInsertRowid,

  // Supprime un média de la base (le fichier est effacé par le contrôleur).
  delete: (id) => db.prepare('DELETE FROM medias WHERE id = ?').run(id),

  /** Ajoute les médias importés, ou met à jour ceux déjà présents. */
  importer: db.transaction((themeId, medias) => {
    const ajout = db.prepare(`
      INSERT INTO medias (theme_id, notion_id, type, titre, texte, url, fichier, ordre)
      VALUES (@theme_id, @notion_id, @type, @titre, @texte, @url, @fichier, @ordre)
      ON CONFLICT (theme_id, notion_id) DO UPDATE SET type = excluded.type, titre = excluded.titre,
        texte = excluded.texte, url = excluded.url, fichier = excluded.fichier, ordre = excluded.ordre`);
    // Les textes sont regroupés à l'import : on les remplace en bloc pour ne pas garder d'anciens morceaux.
    db.prepare("DELETE FROM medias WHERE theme_id = ? AND type = 'texte' AND notion_id IS NOT NULL").run(themeId);
    for (const m of medias) {
      ajout.run({ titre: '', texte: '', url: '', fichier: '', ...m, theme_id: themeId });
    }
  }),
};
