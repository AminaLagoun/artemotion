-- Version 8 : un post est relié à des thèmes (de 2 à 4, vérifié par le formulaire).
BEGIN;
CREATE TABLE post_themes (
  post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  theme_id INTEGER NOT NULL REFERENCES themes(id) ON DELETE CASCADE,
  PRIMARY KEY (post_id, theme_id)
);
PRAGMA user_version = 8;
COMMIT;
