import { extendSchema } from "./schema.ts";
import { Vault } from "./vault.ts";
import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { randomBytes, randomUUID, createHash } from "node:crypto";

export const digest = (v: string) =>
  createHash("sha256").update(v).digest("hex");
export type User = {
  id: string;
  name: string;
  password: string;
  account: string | null;
  admin: number;
};
export class Store {
  db: DatabaseSync;
  vault: Vault;
  constructor(public dir: string, allowLegacyStorage = false) {
    mkdirSync(dir, { recursive: true });
    this.db = new DatabaseSync(resolve(dir, "bridge.sqlite"));
    this.db
      .exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA secure_delete=ON; PRAGMA temp_store=MEMORY;
      CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,name TEXT UNIQUE NOT NULL,password TEXT NOT NULL,account TEXT,admin INTEGER NOT NULL DEFAULT 0);
      CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY,user_id TEXT REFERENCES users(id),expires INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS vault_keys(user_id TEXT PRIMARY KEY REFERENCES users(id),public_key TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS pairing_codes(hash TEXT PRIMARY KEY,source_session TEXT NOT NULL REFERENCES sessions(hash) ON DELETE CASCADE,expires INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS allowed_groups(id TEXT PRIMARY KEY,name TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS selected_groups(user_id TEXT NOT NULL,group_id TEXT NOT NULL,name TEXT NOT NULL,PRIMARY KEY(user_id,group_id));
      CREATE TABLE IF NOT EXISTS memberships(user_id TEXT,group_id TEXT,name TEXT,PRIMARY KEY(user_id,group_id));
      CREATE TABLE IF NOT EXISTS messages(id TEXT PRIMARY KEY,user_id TEXT NOT NULL,group_id TEXT NOT NULL,sender TEXT NOT NULL,body TEXT NOT NULL,timestamp INTEGER NOT NULL,outgoing INTEGER NOT NULL,expires INTEGER);
      CREATE TABLE IF NOT EXISTS photos(id TEXT PRIMARY KEY,message_id TEXT NOT NULL REFERENCES messages(id) ON DELETE CASCADE,data BLOB NOT NULL,width INTEGER NOT NULL,height INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS sender_names(user_id TEXT NOT NULL,sender TEXT NOT NULL,name TEXT NOT NULL,PRIMARY KEY(user_id,sender));
      CREATE TABLE IF NOT EXISTS group_members(user_id TEXT NOT NULL,group_id TEXT NOT NULL,recipient TEXT NOT NULL,number TEXT,PRIMARY KEY(user_id,group_id,recipient));
      CREATE INDEX IF NOT EXISTS member_recipient ON group_members(user_id,recipient);
      CREATE TABLE IF NOT EXISTS direct_chats(user_id TEXT NOT NULL,recipient TEXT NOT NULL,PRIMARY KEY(user_id,recipient));
      CREATE TABLE IF NOT EXISTS message_meta(message_id TEXT PRIMARY KEY REFERENCES messages(id) ON DELETE CASCADE,json TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS files(id TEXT PRIMARY KEY,message_id TEXT NOT NULL REFERENCES messages(id) ON DELETE CASCADE,name TEXT NOT NULL,mime TEXT NOT NULL,data BLOB NOT NULL,photo_id TEXT);
      CREATE INDEX IF NOT EXISTS file_message ON files(message_id);
      CREATE TABLE IF NOT EXISTS uploads(id TEXT PRIMARY KEY,user_id TEXT NOT NULL,group_id TEXT NOT NULL,name TEXT NOT NULL,mime TEXT NOT NULL,data BLOB NOT NULL,expires INTEGER NOT NULL,request_id TEXT);
      CREATE INDEX IF NOT EXISTS photo_message ON photos(message_id);
      CREATE INDEX IF NOT EXISTS message_room ON messages(user_id,group_id,timestamp);
      CREATE INDEX IF NOT EXISTS message_sender ON messages(user_id,sender,id);
      CREATE TABLE IF NOT EXISTS deleted_messages(id TEXT PRIMARY KEY);
      CREATE TABLE IF NOT EXISTS sends(user_id TEXT,request_id TEXT,body_hash TEXT,state TEXT,timestamp INTEGER,PRIMARY KEY(user_id,request_id));`);
    extendSchema(this.db);
    if (!this.db.prepare("PRAGMA table_info(pairing_codes)").all().some(c => c.name === "wrapped_key")) this.db.exec("ALTER TABLE pairing_codes ADD COLUMN wrapped_key TEXT");
    this.vault = new Vault(this, allowLegacyStorage);
    // Pending upload ciphertext uses an ephemeral process key. It cannot survive restart.
    this.db.prepare("DELETE FROM uploads").run();
    if (this.db.prepare("PRAGMA user_version").get()?.user_version === 0) {
      this.db.exec(
        `INSERT OR IGNORE INTO selected_groups SELECT m.user_id,a.id,a.name FROM memberships m JOIN allowed_groups a ON a.id=m.group_id; PRAGMA user_version=1;`,
      );
    }
  }
  addDevice() {
    const id = randomUUID();
    this.db
      .prepare("INSERT INTO users VALUES(?,?,?,NULL,0)")
      .run(id, "device-" + id, "disabled");
    return id;
  }
  user(id: string) {
    return this.db.prepare("SELECT * FROM users WHERE id=?").get(id) as
      User | undefined;
  }
  session(token: string) {
    return this.db
      .prepare(
        "SELECT users.* FROM users JOIN sessions ON user_id=users.id WHERE hash=? AND expires>?",
      )
      .get(digest(token), Date.now()) as User | undefined;
  }
  issueSession(user: string) {
    const token = randomBytes(32).toString("base64url");
    this.db
      .prepare("INSERT INTO sessions VALUES(?,?,?)")
      .run(digest(token), user, Date.now() + 30 * 86400000);
    return token;
  }
  permitted(user: string, group: string) {
    if (group.startsWith("dm:")) return !!this.peer(user, group.slice(3));
    return !!this.db
      .prepare(
        "SELECT 1 FROM memberships m JOIN selected_groups a ON a.group_id=m.group_id AND a.user_id=m.user_id WHERE m.user_id=? AND m.group_id=?",
      )
      .get(user, group);
  }
  peer(user: string, recipient: string) {
    return this.db
      .prepare(
        "SELECT gm.recipient,gm.number FROM group_members gm JOIN memberships m ON m.user_id=gm.user_id AND m.group_id=gm.group_id JOIN selected_groups s ON s.user_id=m.user_id AND s.group_id=m.group_id WHERE gm.user_id=? AND (gm.recipient=? OR gm.number=?) LIMIT 1",
      )
      .get(user, recipient, recipient) as
      { recipient: string; number: string | null } | undefined;
  }
  pruneAccess(user: string) {
    for (const row of this.db
      .prepare("SELECT DISTINCT group_id FROM messages WHERE user_id=?")
      .all(user))
      if (!this.permitted(user, String(row.group_id)))
        this.db
          .prepare("DELETE FROM messages WHERE user_id=? AND group_id=?")
          .run(user, row.group_id);
    for (const row of this.db
      .prepare("SELECT recipient FROM direct_chats WHERE user_id=?")
      .all(user))
      if (!this.peer(user, String(row.recipient)))
        this.db
          .prepare("DELETE FROM direct_chats WHERE user_id=? AND recipient=?")
          .run(user, row.recipient);
    for (const row of this.db
      .prepare("SELECT id,group_id FROM uploads WHERE user_id=?")
      .all(user))
      if (!this.permitted(user, String(row.group_id)))
        this.db.prepare("DELETE FROM uploads WHERE id=?").run(row.id);
  }
  prune() {
    this.db.prepare("DELETE FROM signal_read_events WHERE received<?").run(Date.now()-30*86400000);
    this.db.prepare("INSERT INTO message_change_floors SELECT user_id,group_id,MAX(revision) FROM message_changes WHERE created<? GROUP BY user_id,group_id ON CONFLICT(user_id,group_id) DO UPDATE SET revision=MAX(revision,excluded.revision)").run(Date.now()-86400000);
    this.db.prepare("DELETE FROM message_changes WHERE created<?").run(Date.now()-86400000);

    this.db.prepare("DELETE FROM mcp_tokens WHERE expires<=?").run(Date.now());
    this.db
      .prepare("DELETE FROM messages WHERE expires IS NOT NULL AND expires<=?")
      .run(Date.now());
    this.db.prepare("DELETE FROM sessions WHERE expires<=?").run(Date.now());
    this.db.prepare("DELETE FROM uploads WHERE expires<=?").run(Date.now());
    this.db
      .prepare(
        "DELETE FROM sender_names WHERE NOT EXISTS (SELECT 1 FROM messages WHERE user_id=sender_names.user_id AND sender=sender_names.sender) AND NOT EXISTS (SELECT 1 FROM group_members WHERE user_id=sender_names.user_id AND (recipient=sender_names.sender OR number=sender_names.sender))",
      )
      .run();
  }
}
