-- Version 5 : contenu facultatif d'une œuvre. `image` et `pdf` sont des noms de fichiers de data/medias.
BEGIN;
ALTER TABLE oeuvres ADD COLUMN lien TEXT NOT NULL DEFAULT '';
ALTER TABLE oeuvres ADD COLUMN texte TEXT NOT NULL DEFAULT '';
ALTER TABLE oeuvres ADD COLUMN image TEXT NOT NULL DEFAULT '';
ALTER TABLE oeuvres ADD COLUMN pdf TEXT NOT NULL DEFAULT '';
PRAGMA user_version = 5;
COMMIT;
