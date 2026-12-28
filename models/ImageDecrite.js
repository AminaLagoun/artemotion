// Images décrites : copies d'images venues de Google Drive, avec sujet, symboles, émotion, mouvement et couleurs.
// Les fichiers sont dans data/images-decrites/. Seuls les administrateurs les voient.
// Ce fichier utilise db (la base) et Recherche (compare les mots sans accents ni majuscules,
// avec les synonymes et les familles de mots, comme la barre 🔍).
const { db } = require('../config/database');
const { analyser, noter } = require('./Recherche');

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

  /** Images d'un dossier (tous s'il est vide) qui répondent à tous les mots cherchés, les plus proches d'abord. */
  chercher(demande, dossier) {
    const images = db.prepare("SELECT * FROM images_decrites WHERE ? IN ('', dossier) ORDER BY dossier, nom COLLATE NOCASE, id").all(dossier);
    const termes = analyser(demande);
    if (!termes.length) return { images, synonymes: [] };
    // Le sujet compte plus que le reste de la description, puis que le nom du fichier. Un nom de fichier exact passe en premier.
    const points = (i) => (i.nom === demande ? Infinity : noter(termes, {
      titre: i.sujet, texte: [i.symboles, i.emotion, i.mouvement, i.couleurs].join(' · '), contexte: `${i.nom} ${i.dossier}`,
    }));
    return {
      images: images.map((i) => ({ ...i, points: points(i) })).filter((i) => i.points).sort((a, b) => (a.points < b.points) - (a.points > b.points)),
      synonymes: [...new Set(termes.flatMap((x) => x.synonymes))],
    };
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
