-- Version 9 : moyens de contact facultatifs, visibles seulement par la personne et les administrateurs.
BEGIN;
ALTER TABLE users ADD COLUMN email TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN telephone TEXT NOT NULL DEFAULT '';
PRAGMA user_version = 9;
COMMIT;
