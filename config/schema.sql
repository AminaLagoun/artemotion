-- Version 1 : les tables de départ. Une table est comme un tableau : une colonne par information, une ligne par élément.
-- PRIMARY KEY : numéro unique. NOT NULL : obligatoire. REFERENCES : renvoie à une ligne d'une autre table.
-- ON DELETE CASCADE : supprimé en même temps que cette ligne. x et y : place sur la carte.

BEGIN;

-- Comptes. `mot_de_passe` contient une empreinte, jamais le mot de passe lui-même.
CREATE TABLE users (
  id INTEGER PRIMARY KEY,
  pseudo TEXT NOT NULL UNIQUE COLLATE NOCASE,
  mot_de_passe TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  cree_le TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Personnes connectées, jusqu'à la date `expire_le`.
CREATE TABLE sessions (
  jeton TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expire_le INTEGER NOT NULL
);

-- Thèmes de la carte.
CREATE TABLE themes (
  id INTEGER PRIMARY KEY,
  nom TEXT NOT NULL UNIQUE COLLATE NOCASE,
  couleur TEXT NOT NULL,
  x REAL NOT NULL,
  y REAL NOT NULL
);

-- Une œuvre appartient au catalogue : elle survit à la suppression de son auteur de fiche.
CREATE TABLE oeuvres (
  id INTEGER PRIMARY KEY,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  titre TEXT NOT NULL,
  auteur TEXT NOT NULL,
  edition TEXT NOT NULL DEFAULT '',
  date TEXT NOT NULL,
  support TEXT NOT NULL,
  x REAL NOT NULL,
  y REAL NOT NULL
);

-- Quelle œuvre appartient à quels thèmes : une ligne par couple.
CREATE TABLE oeuvre_themes (
  oeuvre_id INTEGER NOT NULL REFERENCES oeuvres(id) ON DELETE CASCADE,
  theme_id INTEGER NOT NULL REFERENCES themes(id) ON DELETE CASCADE,
  PRIMARY KEY (oeuvre_id, theme_id)
);

-- Posts publiés par les membres.
CREATE TABLE posts (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  titre TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('texte', 'lien', 'image')),
  texte TEXT NOT NULL DEFAULT '',
  url TEXT NOT NULL DEFAULT '',
  image TEXT NOT NULL DEFAULT '',
  x REAL NOT NULL,
  y REAL NOT NULL,
  cree_le TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Un commentaire est posé sous un post, sous une œuvre, ou libre sur la carte.
CREATE TABLE comments (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  post_id INTEGER REFERENCES posts(id) ON DELETE CASCADE,
  oeuvre_id INTEGER REFERENCES oeuvres(id) ON DELETE CASCADE,
  texte TEXT NOT NULL,
  x REAL NOT NULL,
  y REAL NOT NULL,
  cree_le TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK (post_id IS NULL OR oeuvre_id IS NULL)
);

-- Traits tracés à la main, avec un contenu facultatif (texte, lien ou image).
CREATE TABLE links (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  source_type TEXT NOT NULL,
  source_id INTEGER NOT NULL,
  cible_type TEXT NOT NULL,
  cible_id INTEGER NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('aucun', 'texte', 'lien', 'image')),
  texte TEXT NOT NULL DEFAULT '',
  url TEXT NOT NULL DEFAULT '',
  image TEXT NOT NULL DEFAULT ''
);

-- Les extrémités d'un trait sont polymorphes : ces déclencheurs remplacent les clés étrangères.
CREATE TRIGGER themes_links AFTER DELETE ON themes BEGIN
  DELETE FROM links WHERE (source_type = 'theme' AND source_id = OLD.id) OR (cible_type = 'theme' AND cible_id = OLD.id);
END;
CREATE TRIGGER oeuvres_links AFTER DELETE ON oeuvres BEGIN
  DELETE FROM links WHERE (source_type = 'oeuvre' AND source_id = OLD.id) OR (cible_type = 'oeuvre' AND cible_id = OLD.id);
END;
CREATE TRIGGER posts_links AFTER DELETE ON posts BEGIN
  DELETE FROM links WHERE (source_type = 'post' AND source_id = OLD.id) OR (cible_type = 'post' AND cible_id = OLD.id);
END;
CREATE TRIGGER comments_links AFTER DELETE ON comments BEGIN
  DELETE FROM links WHERE (source_type = 'comment' AND source_id = OLD.id) OR (cible_type = 'comment' AND cible_id = OLD.id);
END;

PRAGMA user_version = 1;
COMMIT;
