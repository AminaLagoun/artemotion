-- Version 11 : images décrites, copiées depuis Google Drive et réservées aux administrateurs.
-- `source` est l'identifiant du fichier dans Drive. `corrigee` vaut 1 quand un administrateur a changé la description.
BEGIN;
CREATE TABLE images_decrites (
  id INTEGER PRIMARY KEY,
  source TEXT NOT NULL UNIQUE,
  dossier TEXT NOT NULL,
  nom TEXT NOT NULL,
  fichier TEXT NOT NULL,
  sujet TEXT NOT NULL,
  symboles TEXT NOT NULL DEFAULT '',
  emotion TEXT NOT NULL DEFAULT '',
  mouvement TEXT NOT NULL DEFAULT '',
  couleurs TEXT NOT NULL DEFAULT '',
  corrigee INTEGER NOT NULL DEFAULT 0
);
PRAGMA user_version = 11;
COMMIT;
