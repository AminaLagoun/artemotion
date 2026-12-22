-- Version 2 : catégories de thèmes et médias (images, vidéos, sons, PDF, liens, textes).
BEGIN;

ALTER TABLE themes ADD COLUMN categorie TEXT NOT NULL DEFAULT '';

-- `notion_id` identifie le bloc d'origine : relancer l'import met à jour au lieu de dupliquer.
CREATE TABLE medias (
  id INTEGER PRIMARY KEY,
  theme_id INTEGER NOT NULL REFERENCES themes(id) ON DELETE CASCADE,
  notion_id TEXT,
  type TEXT NOT NULL CHECK (type IN ('image', 'video', 'son', 'document', 'texte', 'lien')),
  titre TEXT NOT NULL DEFAULT '',
  texte TEXT NOT NULL DEFAULT '',
  url TEXT NOT NULL DEFAULT '',
  fichier TEXT NOT NULL DEFAULT '',
  ordre INTEGER NOT NULL DEFAULT 0,
  UNIQUE (theme_id, notion_id)
);

PRAGMA user_version = 2;
COMMIT;
