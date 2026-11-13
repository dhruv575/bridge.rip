import type { DatabaseSync } from "node:sqlite";
export function extendSchema(db: DatabaseSync) {
  db.exec(`
 CREATE TABLE IF NOT EXISTS shared_people(person_id TEXT PRIMARY KEY,image BLOB NOT NULL,width INTEGER NOT NULL,height INTEGER NOT NULL,updated INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS reactions(message_id TEXT REFERENCES messages(id) ON DELETE CASCADE,reactor TEXT,emoji TEXT NOT NULL,removed INTEGER NOT NULL DEFAULT 0,event_at INTEGER NOT NULL,PRIMARY KEY(message_id,reactor));
 CREATE TABLE IF NOT EXISTS message_quotes(message_id TEXT PRIMARY KEY REFERENCES messages(id) ON DELETE CASCADE,author TEXT NOT NULL,timestamp INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS saved_messages(user_id TEXT,message_id TEXT REFERENCES messages(id) ON DELETE CASCADE,state TEXT NOT NULL DEFAULT 'saved',due INTEGER,note TEXT NOT NULL DEFAULT '',created INTEGER NOT NULL,PRIMARY KEY(user_id,message_id));
 CREATE TABLE IF NOT EXISTS read_state(user_id TEXT,group_id TEXT,last_read INTEGER NOT NULL,PRIMARY KEY(user_id,group_id));
 CREATE TABLE IF NOT EXISTS ai_settings(user_id TEXT PRIMARY KEY,enabled INTEGER NOT NULL DEFAULT 0);
 CREATE TABLE IF NOT EXISTS ai_results(id TEXT PRIMARY KEY,user_id TEXT NOT NULL,kind TEXT NOT NULL,result TEXT NOT NULL,expires INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS ai_sources(result_id TEXT REFERENCES ai_results(id) ON DELETE CASCADE,message_id TEXT REFERENCES messages(id) ON DELETE CASCADE,PRIMARY KEY(result_id,message_id));
 CREATE INDEX IF NOT EXISTS ai_sources_message ON ai_sources(message_id);
 CREATE TRIGGER IF NOT EXISTS ai_message_deleted BEFORE DELETE ON messages BEGIN DELETE FROM ai_results WHERE id IN (SELECT result_id FROM ai_sources WHERE message_id=old.id); END;
 CREATE TRIGGER IF NOT EXISTS ai_message_changed AFTER UPDATE OF body ON messages WHEN old.body<>new.body BEGIN DELETE FROM ai_results WHERE id IN (SELECT result_id FROM ai_sources WHERE message_id=new.id); END;
 CREATE TABLE IF NOT EXISTS mcp_tokens(hash TEXT PRIMARY KEY,user_id TEXT NOT NULL,label TEXT NOT NULL,created INTEGER NOT NULL,expires INTEGER NOT NULL);
 CREATE VIRTUAL TABLE IF NOT EXISTS message_search USING fts5(message_id UNINDEXED,user_id UNINDEXED,body,attachments,tokenize='unicode61 remove_diacritics 2');
 CREATE TRIGGER IF NOT EXISTS search_insert AFTER INSERT ON messages BEGIN INSERT INTO message_search(message_id,user_id,body,attachments) VALUES(new.id,new.user_id,new.body,''); END;
 CREATE TRIGGER IF NOT EXISTS search_update AFTER UPDATE OF body ON messages BEGIN UPDATE message_search SET body=new.body WHERE message_id=new.id; END;
 CREATE TRIGGER IF NOT EXISTS search_delete AFTER DELETE ON messages BEGIN DELETE FROM message_search WHERE message_id=old.id; END;
 CREATE TRIGGER IF NOT EXISTS search_file_insert AFTER INSERT ON files BEGIN UPDATE message_search SET attachments=(SELECT group_concat(name,' ') FROM files WHERE message_id=new.message_id) WHERE message_id=new.message_id; END;
 CREATE TRIGGER IF NOT EXISTS search_file_delete AFTER DELETE ON files BEGIN UPDATE message_search SET attachments=COALESCE((SELECT group_concat(name,' ') FROM files WHERE message_id=old.message_id),'') WHERE message_id=old.message_id; END;
 INSERT INTO message_search(message_id,user_id,body,attachments) SELECT m.id,m.user_id,m.body,COALESCE((SELECT group_concat(name,' ') FROM files WHERE message_id=m.id),'') FROM messages m WHERE NOT EXISTS(SELECT 1 FROM message_search s WHERE s.message_id=m.id);
 `);
}
