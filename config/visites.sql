-- Version 10 : compteur de clics. Une ligne par jour et par page, avec le nombre d'ouvertures.
-- Rien sur les personnes : ni pseudo, ni adresse IP, ni appareil.
BEGIN;
CREATE TABLE visites (
  jour TEXT NOT NULL,
  page TEXT NOT NULL,
  nombre INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (jour, page)
);
PRAGMA user_version = 10;
COMMIT;
