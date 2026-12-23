-- Version 7 : places des thèmes choisies par un membre, pour lui seul.
BEGIN;
CREATE TABLE positions_membres (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  theme_id INTEGER NOT NULL REFERENCES themes(id) ON DELETE CASCADE,
  x REAL NOT NULL,
  y REAL NOT NULL,
  PRIMARY KEY (user_id, theme_id)
);
PRAGMA user_version = 7;
COMMIT;
