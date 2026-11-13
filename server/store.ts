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
  constructor(public dir: string) {
    mkdirSync(dir, { recursive: true });
    this.db = new DatabaseSync(resolve(dir, "bridge.sqlite"));
    this.db
      .exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA secure_delete=ON;
      CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,name TEXT UNIQUE NOT NULL,password TEXT NOT NULL,account TEXT,admin INTEGER NOT NULL DEFAULT 0);
      CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY,user_id TEXT REFERENCES users(id),expires INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS allowed_groups(id TEXT PRIMARY KEY,name TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS selected_groups(user_id TEXT NOT NULL,group_id TEXT NOT NULL,name TEXT NOT NULL,PRIMARY KEY(user_id,group_id));
      CREATE TABLE IF NOT EXISTS memberships(user_id TEXT,group_id TEXT,name TEXT,PRIMARY KEY(user_id,group_id));
      CREATE TABLE IF NOT EXISTS messages(id TEXT PRIMARY KEY,user_id TEXT NOT NULL,group_id TEXT NOT NULL,sender TEXT NOT NULL,body TEXT NOT NULL,timestamp INTEGER NOT NULL,outgoing INTEGER NOT NULL,expires INTEGER);
      CREATE TABLE IF NOT EXISTS photos(id TEXT PRIMARY KEY,message_id TEXT NOT NULL REFERENCES messages(id) ON DELETE CASCADE,data BLOB NOT NULL,width INTEGER NOT NULL,height INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS sender_names(user_id TEXT NOT NULL,sender TEXT NOT NULL,name TEXT NOT NULL,PRIMARY KEY(user_id,sender));
      CREATE INDEX IF NOT EXISTS photo_message ON photos(message_id);
      CREATE INDEX IF NOT EXISTS message_room ON messages(user_id,group_id,timestamp);
      CREATE INDEX IF NOT EXISTS message_sender ON messages(user_id,sender,id);
      CREATE TABLE IF NOT EXISTS deleted_messages(id TEXT PRIMARY KEY);
      CREATE TABLE IF NOT EXISTS sends(user_id TEXT,request_id TEXT,body_hash TEXT,state TEXT,timestamp INTEGER,PRIMARY KEY(user_id,request_id));`);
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
    return !!this.db
      .prepare(
        "SELECT 1 FROM memberships m JOIN selected_groups a ON a.group_id=m.group_id AND a.user_id=m.user_id WHERE m.user_id=? AND m.group_id=?",
      )
      .get(user, group);
  }
  prune() {
    this.db
      .prepare("DELETE FROM messages WHERE expires IS NOT NULL AND expires<=?")
      .run(Date.now());
    this.db.prepare("DELETE FROM sessions WHERE expires<=?").run(Date.now());
    this.db
      .prepare(
        "DELETE FROM sender_names WHERE NOT EXISTS (SELECT 1 FROM messages WHERE user_id=sender_names.user_id AND sender=sender_names.sender)",
      )
      .run();
  }
}
