-- Version 6 : thèmes modifiables et relations automatiques masquables par un administrateur.
BEGIN;
-- `nom_origine` : nom avant le premier renommage. L'import, la hiérarchie et les dossiers Drive s'y repèrent.
ALTER TABLE themes ADD COLUMN nom_origine TEXT NOT NULL DEFAULT '' COLLATE NOCASE;
-- `couleur_choisie` : vide, la couleur vient de config/hierarchie.json.
ALTER TABLE themes ADD COLUMN couleur_choisie TEXT NOT NULL DEFAULT '';
CREATE TABLE relations_masquees (
  a INTEGER NOT NULL REFERENCES themes(id) ON DELETE CASCADE,
  b INTEGER NOT NULL REFERENCES themes(id) ON DELETE CASCADE,
  PRIMARY KEY (a, b),
  CHECK (a < b)
);
PRAGMA user_version = 6;
COMMIT;
