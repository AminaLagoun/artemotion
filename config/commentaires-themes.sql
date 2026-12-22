-- Version 4 : un commentaire peut aussi être posé sous un thème.
BEGIN;
ALTER TABLE comments ADD COLUMN theme_id INTEGER REFERENCES themes(id) ON DELETE CASCADE
  CHECK (theme_id IS NULL OR (post_id IS NULL AND oeuvre_id IS NULL));
PRAGMA user_version = 4;
COMMIT;
