// Images décrites : copies d'images venues de Google Drive, avec sujet, symboles, émotion, mouvement et couleurs.
// Les fichiers sont dans data/images-decrites/. Seuls les administrateurs les voient.
// Ce fichier utilise db (la base) et plier (compare des textes sans accents ni majuscules).
const { db } = require('../config/database');
const { plier } = require('./Recherche');

// Champs d'une description, avec leur nom à l'écran.
const CHAMPS = [
  ['sujet', 'Sujet'], ['symboles', 'Éléments et symboles'], ['emotion', 'Émotion'],
  ['mouvement', 'Mouvement artistique'], ['couleurs', 'Couleurs'],
];

/** Titre complet, en une seule ligne. */
const titre = (i) => [i.sujet, i.symboles && `symboles : ${i.symboles}`, i.emotion && `émotion : ${i.emotion}`,
  i.mouvement && `mouvement : ${i.mouvement}`, i.couleurs && `couleurs : ${i.couleurs}`].filter(Boolean).join(' · ');

module.exports = {
  CHAMPS,
  titre,
  find: (id) => db.prepare('SELECT * FROM images_decrites WHERE id = ?').get(id),
  dossiers: () => db.prepare('SELECT DISTINCT dossier FROM images_decrites ORDER BY dossier').pluck().all(),

  /** Images d'un dossier (tous s'il est vide) qui contiennent tous les mots cherchés. */
  chercher(demande, dossier) {
    const mots = plier(demande).split(' ').filter(Boolean);
    return db.prepare("SELECT * FROM images_decrites WHERE ? IN ('', dossier) ORDER BY dossier, nom COLLATE NOCASE, id").all(dossier)
      .filter((i) => { const texte = plier(`${titre(i)} ${i.nom}`); return mots.every((m) => texte.includes(m)); });
  },

  /** Correction faite à la main par un administrateur. */
  corriger: (id, i) => db.prepare(`UPDATE images_decrites SET sujet = @sujet, symboles = @symboles, emotion = @emotion,
    mouvement = @mouvement, couleurs = @couleurs, corrigee = 1 WHERE id = @id`).run({ ...i, id }),

  /** Ajoute une image, ou met à jour sa description. Une description corrigée à la main n'est jamais remplacée. */
  importer: (i) => db.prepare(`INSERT INTO images_decrites (source, dossier, nom, fichier, sujet, symboles, emotion, mouvement, couleurs)
    VALUES (@source, @dossier, @nom, @fichier, @sujet, @symboles, @emotion, @mouvement, @couleurs)
    ON CONFLICT (source) DO UPDATE SET dossier = excluded.dossier, nom = excluded.nom, fichier = excluded.fichier,
      sujet = excluded.sujet, symboles = excluded.symboles, emotion = excluded.emotion, mouvement = excluded.mouvement,
      couleurs = excluded.couleurs WHERE corrigee = 0`).run(i),
};
