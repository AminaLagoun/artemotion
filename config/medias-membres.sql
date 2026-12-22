-- Version 3 : médias ajoutés par les membres. Sans membre, le média vient de Notion.
BEGIN;
ALTER TABLE medias ADD COLUMN user_id INTEGER REFERENCES users(id) ON DELETE CASCADE;
PRAGMA user_version = 3;
COMMIT;
