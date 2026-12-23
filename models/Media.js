const { db } = require('../config/database');

/** Adresse du lecteur intégré pour YouTube et Vimeo, sinon null. */
function lecteur(adresse) {
  let u;
  try { u = new URL(adresse); } catch { return null; }
  const hote = u.hostname.replace(/^(www|m)\./, '');
  if (hote === 'vimeo.com') {
    const id = /^\/(\d+)/.exec(u.pathname);
    return id && `https://player.vimeo.com/video/${id[1]}`;
  }
  let id = null;
  if (hote === 'youtu.be') id = u.pathname.slice(1);
  else if (hote === 'youtube.com' || hote === 'youtube-nocookie.com') {
    id = u.searchParams.get('v') || (/^\/(?:embed|shorts|live)\/([^/]+)/.exec(u.pathname) || [])[1];
  }
  if (!/^[\w-]{11}$/.test(id || '')) return null;
  const debut = parseInt(u.searchParams.get('t') || u.searchParams.get('start'), 10);
  return `https://www.youtube-nocookie.com/embed/${id}${debut ? `?start=${debut}` : ''}`;
}

module.exports = {
  lecteur,

  find: (id) => db.prepare('SELECT * FROM medias WHERE id = ?').get(id),

  duTheme: (id) => db.prepare(`SELECT m.*, u.pseudo FROM medias m LEFT JOIN users u ON u.id = m.user_id
    WHERE m.theme_id = ? ORDER BY m.user_id IS NOT NULL, m.ordre, m.id`).all(id)
    .map((m) => ({ ...m, lecteur: m.type === 'video' ? lecteur(m.url) : null })),

  /** Liens et vidéos en ligne, avec le nom de leur thème. */
  adresses: () => db.prepare(`SELECT m.*, t.nom AS theme FROM medias m JOIN themes t ON t.id = m.theme_id
    WHERE m.type IN ('lien', 'video') AND m.fichier = '' ORDER BY t.nom, m.ordre, m.id`).all(),

  modifier: (m) => db.prepare('UPDATE medias SET titre = ?, url = ?, texte = ? WHERE id = ?').run(m.titre, m.url, m.texte, m.id),

  compter: (id) => db.prepare('SELECT COUNT(*) n FROM medias WHERE theme_id = ?').get(id).n,

  /** Dossiers Google Drive liés à un thème, chacun une seule fois. */
  dossiersDrive(id) {
    const vus = new Map();
    for (const { url } of db.prepare("SELECT url FROM medias WHERE theme_id = ? AND type = 'lien' ORDER BY ordre, id").all(id)) {
      const [, dossier] = /^https:\/\/drive\.google\.com\/drive\/(?:u\/\d\/)?folders\/([\w-]+)/.exec(url) || [];
      if (dossier && !vus.has(dossier)) vus.set(dossier, url);
    }
    return [...vus.values()];
  },

  fichiersDe: (id) => db.prepare("SELECT fichier FROM medias WHERE theme_id = ? AND fichier <> ''")
    .all(id).map((m) => m.fichier),

  fichiersDuMembre: (id) => db.prepare("SELECT fichier FROM medias WHERE user_id = ? AND fichier <> ''")
    .all(id).map((m) => m.fichier),

  create: (m) => db.prepare(`
    INSERT INTO medias (theme_id, user_id, type, titre, texte, url, fichier)
    VALUES (@theme_id, @user_id, @type, @titre, @texte, @url, @fichier)`).run(m).lastInsertRowid,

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
