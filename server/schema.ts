import type { DatabaseSync } from "node:sqlite";
export function extendSchema(db: DatabaseSync) {
  db.exec("CREATE TABLE IF NOT EXISTS send_receipts(user_id TEXT NOT NULL,request_id TEXT NOT NULL,group_id TEXT NOT NULL,message_id TEXT,PRIMARY KEY(user_id,request_id));");
  db.exec("CREATE TABLE IF NOT EXISTS photo_thumbnails(photo_id TEXT PRIMARY KEY REFERENCES photos(id) ON DELETE CASCADE,data BLOB NOT NULL);");
  db.exec("CREATE INDEX IF NOT EXISTS messages_search_recent ON messages(user_id,timestamp DESC,id DESC); CREATE INDEX IF NOT EXISTS messages_search_group ON messages(user_id,group_id,timestamp DESC,id DESC);");
  db.exec("CREATE TABLE IF NOT EXISTS server_migrations(user_id TEXT PRIMARY KEY);");
  db.exec(`CREATE TABLE IF NOT EXISTS servers(id TEXT PRIMARY KEY,user_id TEXT NOT NULL,name TEXT NOT NULL,created INTEGER NOT NULL,UNIQUE(id,user_id));
    CREATE TABLE IF NOT EXISTS server_icons(server_id TEXT PRIMARY KEY REFERENCES servers(id) ON DELETE CASCADE, image TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS servers_owner ON servers(user_id);
    CREATE TABLE IF NOT EXISTS server_channels(server_id TEXT NOT NULL,user_id TEXT NOT NULL,group_id TEXT NOT NULL,position INTEGER NOT NULL,PRIMARY KEY(server_id,group_id),FOREIGN KEY(server_id,user_id) REFERENCES servers(id,user_id) ON DELETE CASCADE);
    CREATE INDEX IF NOT EXISTS server_channels_owner ON server_channels(user_id,group_id);`);
  db.exec(`CREATE TABLE IF NOT EXISTS history_sources(user_id TEXT PRIMARY KEY REFERENCES users(id),hash TEXT NOT NULL UNIQUE,expires INTEGER NOT NULL,seen INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS history_jobs(server_id TEXT PRIMARY KEY REFERENCES servers(id) ON DELETE CASCADE,user_id TEXT NOT NULL,id TEXT NOT NULL UNIQUE,state TEXT NOT NULL,processed INTEGER NOT NULL,total INTEGER NOT NULL,updated INTEGER NOT NULL,lease TEXT);`);
  db.exec(`DROP TRIGGER IF EXISTS ai_message_deleted; DROP TRIGGER IF EXISTS ai_message_changed; DROP TABLE IF EXISTS ai_sources; DROP TABLE IF EXISTS ai_results; DROP TABLE IF EXISTS ai_settings;

 CREATE TABLE IF NOT EXISTS shared_people(person_id TEXT PRIMARY KEY,image BLOB NOT NULL,width INTEGER NOT NULL,height INTEGER NOT NULL,updated INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS file_lengths(id TEXT PRIMARY KEY REFERENCES files(id) ON DELETE CASCADE,bytes INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS reactions(message_id TEXT REFERENCES messages(id) ON DELETE CASCADE,reactor TEXT,emoji TEXT NOT NULL,removed INTEGER NOT NULL DEFAULT 0,event_at INTEGER NOT NULL,PRIMARY KEY(message_id,reactor));
 CREATE TABLE IF NOT EXISTS message_quotes(message_id TEXT PRIMARY KEY REFERENCES messages(id) ON DELETE CASCADE,author TEXT NOT NULL,timestamp INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS saved_messages(user_id TEXT,message_id TEXT REFERENCES messages(id) ON DELETE CASCADE,state TEXT NOT NULL DEFAULT 'saved',due INTEGER,note TEXT NOT NULL DEFAULT '',created INTEGER NOT NULL,PRIMARY KEY(user_id,message_id));
 CREATE TABLE IF NOT EXISTS read_state(user_id TEXT,group_id TEXT,last_read INTEGER NOT NULL,PRIMARY KEY(user_id,group_id));
 CREATE TABLE IF NOT EXISTS signal_read_delivery(message_id TEXT PRIMARY KEY REFERENCES messages(id) ON DELETE CASCADE,state TEXT NOT NULL,next_attempt INTEGER NOT NULL,attempts INTEGER NOT NULL);
 CREATE INDEX IF NOT EXISTS signal_read_pending ON signal_read_delivery(state,next_attempt);
 CREATE TABLE IF NOT EXISTS signal_read_events(user_id TEXT NOT NULL REFERENCES users(id),sender TEXT NOT NULL,timestamp INTEGER NOT NULL,received INTEGER NOT NULL,PRIMARY KEY(user_id,sender,timestamp));
 CREATE TRIGGER IF NOT EXISTS reconcile_signal_read AFTER INSERT ON messages WHEN new.outgoing=0 AND EXISTS(SELECT 1 FROM signal_read_events WHERE user_id=new.user_id AND sender=new.sender AND timestamp=new.timestamp) BEGIN
 INSERT INTO read_state VALUES(new.user_id,new.group_id,new.timestamp) ON CONFLICT(user_id,group_id) DO UPDATE SET last_read=MAX(last_read,excluded.last_read);
 INSERT INTO signal_read_delivery SELECT id,'done',0,0 FROM messages WHERE user_id=new.user_id AND group_id=new.group_id AND timestamp<=new.timestamp AND outgoing=0 ON CONFLICT(message_id) DO UPDATE SET state='done';
 END;
 CREATE TABLE IF NOT EXISTS mcp_tokens(hash TEXT PRIMARY KEY,user_id TEXT NOT NULL,label TEXT NOT NULL,created INTEGER NOT NULL,expires INTEGER NOT NULL);
 CREATE VIRTUAL TABLE IF NOT EXISTS message_search USING fts5(message_id UNINDEXED,user_id UNINDEXED,body,attachments,tokenize='unicode61 remove_diacritics 2');
 DROP TRIGGER IF EXISTS search_insert; DROP TRIGGER IF EXISTS search_update;
 INSERT INTO message_search(message_search,rank) VALUES('secure-delete',1);
 CREATE TRIGGER IF NOT EXISTS search_insert AFTER INSERT ON messages WHEN NOT EXISTS(SELECT 1 FROM vault_keys WHERE user_id=new.user_id) BEGIN INSERT INTO message_search(message_id,user_id,body,attachments) VALUES(new.id,new.user_id,new.body,''); END;
 CREATE TRIGGER IF NOT EXISTS search_update AFTER UPDATE OF body ON messages WHEN NOT EXISTS(SELECT 1 FROM vault_keys WHERE user_id=new.user_id) BEGIN UPDATE message_search SET body=new.body WHERE message_id=new.id; END;
 CREATE TRIGGER IF NOT EXISTS search_delete AFTER DELETE ON messages BEGIN DELETE FROM message_search WHERE message_id=old.id; END;
 CREATE TRIGGER IF NOT EXISTS search_file_insert AFTER INSERT ON files BEGIN UPDATE message_search SET attachments=(SELECT group_concat(name,' ') FROM files WHERE message_id=new.message_id) WHERE message_id=new.message_id; END;
 CREATE TRIGGER IF NOT EXISTS search_file_delete AFTER DELETE ON files BEGIN UPDATE message_search SET attachments=COALESCE((SELECT group_concat(name,' ') FROM files WHERE message_id=old.message_id),'') WHERE message_id=old.message_id; END;
 INSERT INTO message_search(message_id,user_id,body,attachments) SELECT m.id,m.user_id,m.body,COALESCE((SELECT group_concat(name,' ') FROM files WHERE message_id=m.id),'') FROM messages m WHERE NOT EXISTS(SELECT 1 FROM vault_keys WHERE user_id=m.user_id) AND NOT EXISTS(SELECT 1 FROM message_search s WHERE s.message_id=m.id);
 `);
  db.exec("CREATE TABLE IF NOT EXISTS vault_versions(user_id TEXT PRIMARY KEY, revision INTEGER NOT NULL); INSERT OR IGNORE INTO vault_versions SELECT id,0 FROM users;");
  db.exec(`CREATE TABLE IF NOT EXISTS message_change_floors(user_id TEXT NOT NULL,group_id TEXT NOT NULL,revision INTEGER NOT NULL,PRIMARY KEY(user_id,group_id));
    CREATE TABLE IF NOT EXISTS message_changes(revision INTEGER PRIMARY KEY AUTOINCREMENT,user_id TEXT NOT NULL,group_id TEXT NOT NULL,message_id TEXT NOT NULL,created INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS message_changes_owner ON message_changes(user_id,group_id,revision);
    CREATE INDEX IF NOT EXISTS message_changes_account ON message_changes(user_id,revision);
    CREATE INDEX IF NOT EXISTS message_changes_created ON message_changes(created);`);
  for(const table of ["messages","files","photos","message_meta","reactions","saved_messages"]){
    for(const operation of ["INSERT","UPDATE","DELETE"]){
      const row=operation==="DELETE"?"old":"new";
      const select=table==="messages"?`SELECT ${row}.user_id,${row}.group_id,${row}.id`:`SELECT user_id,group_id,id FROM messages WHERE id=${row}.message_id`;
      db.exec(`CREATE TRIGGER IF NOT EXISTS delta_${table}_${operation} AFTER ${operation} ON ${table} BEGIN INSERT INTO message_changes(user_id,group_id,message_id,created) SELECT user_id,group_id,id,CAST(unixepoch('subsec')*1000 AS INTEGER) FROM (${table==="messages"?`SELECT ${row}.user_id AS user_id,${row}.group_id AS group_id,${row}.id AS id`:select}); END;`);
    }
  }
  for (const table of ["messages","saved_messages","files","photos","message_meta","reactions"]) {
    for (const operation of ["INSERT","UPDATE","DELETE"]) {
      const row=operation === "DELETE" ? "old" : "new";
      const owner=["messages","saved_messages"].includes(table) ? `${row}.user_id` : `(SELECT user_id FROM messages WHERE id=${row}.message_id)`;
      db.exec(`CREATE TRIGGER IF NOT EXISTS vault_${table}_${operation} AFTER ${operation} ON ${table} BEGIN
        INSERT INTO vault_versions(user_id,revision) SELECT ${owner},1 WHERE ${owner} IS NOT NULL
        ON CONFLICT(user_id) DO UPDATE SET revision=revision+1; END;`);
    }
  }
}
