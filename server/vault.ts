import { seal, PREFIX, publicKey, makeSecret, open } from "../shared/vaultCrypto.ts";
import type { Store } from "./store.ts";
import { createHmac, randomBytes } from "node:crypto";

export class Vault {
  private uploadKey = makeSecret();
  private fingerprintKey = randomBytes(32);
  fingerprint(value:string) {return createHmac("sha256",this.fingerprintKey).update(value).digest("hex");}
  constructor(private store: Store, readonly allowLegacy = false) {}
  key(user: string) { return this.store.db.prepare("SELECT public_key FROM vault_keys WHERE user_id=?").get(user)?.public_key as string | undefined; }
  text(user: string, context: string, value: string) {
    const key = this.key(user);
    if (!key) {
      if (this.allowLegacy) return value;
      throw Object.assign(Error("Unlock encrypted history before connecting Signal"), { statusCode: 428 });
    }
    return seal(value, key, context);
  }
  bytes(user: string, context: string, value: Uint8Array) {
    if (!this.key(user) && this.allowLegacy) return Buffer.from(value);
    return Buffer.from(this.text(user, context, Buffer.from(value).toString("base64")));
  }
  metadata(user: string, id: string, meta: any) {
    return { ...meta, previews: (meta.previews ?? []).map((p: any, i: number) => ({ ...p,
      url: this.text(user, `meta:${id}:${i}:url`, p.url ?? ""),
      title: this.text(user, `meta:${id}:${i}:title`, p.title ?? ""),
      description: this.text(user, `meta:${id}:${i}:description`, p.description ?? ""),
    })) };
  }
  upload(bytes: Uint8Array) { return Buffer.from(seal(Buffer.from(bytes).toString("base64"), publicKey(this.uploadKey), "pending-upload")); }
  uploadName(name: string) { return seal(name,publicKey(this.uploadKey),"pending-name"); }
  readName(name: string) { return open(name,this.uploadKey,"pending-name"); }
  readUpload(bytes: Uint8Array) { return Buffer.from(open(Buffer.from(bytes).toString(), this.uploadKey, "pending-upload"), "base64"); }
  migrate(user: string, key: string) {
    const existing = this.key(user);
    if (existing) {
      if (existing !== key) throw Object.assign(Error("History key already exists; restore it on this device"), { statusCode: 409 });
      return;
    }
    const db = this.store.db;
    db.exec("BEGIN IMMEDIATE");
    try {
      db.prepare("INSERT INTO vault_keys VALUES(?,?)").run(user, key);
      for (const m of db.prepare("SELECT * FROM messages WHERE user_id=?").all(user)) {
        const id = String(m.id);
        db.prepare("INSERT OR IGNORE INTO file_lengths SELECT id,length(data) FROM files WHERE message_id=?").run(id);
        db.prepare("UPDATE messages SET body=? WHERE id=?").run(this.text(user, `body:${id}`, String(m.body)), id);
        const meta = db.prepare("SELECT json FROM message_meta WHERE message_id=?").get(id);
        if (meta) db.prepare("UPDATE message_meta SET json=? WHERE message_id=?").run(JSON.stringify(this.metadata(user,id,JSON.parse(String(meta.json)))),id);
        for (const p of db.prepare("SELECT * FROM photos WHERE message_id=?").all(id)) db.prepare("UPDATE photos SET data=? WHERE id=?").run(this.bytes(user, `photo:${p.id}`, p.data as Uint8Array),p.id);
        for (const p of db.prepare("SELECT t.* FROM photo_thumbnails t JOIN photos p ON p.id=t.photo_id WHERE p.message_id=?").all(id)) db.prepare("UPDATE photo_thumbnails SET data=? WHERE photo_id=?").run(this.bytes(user,`photo:${p.photo_id}:thumbnail`,p.data as Uint8Array),p.photo_id);
        for (const f of db.prepare("SELECT * FROM files WHERE message_id=?").all(id)) db.prepare("UPDATE files SET name=?,data=? WHERE id=?").run(this.text(user,`filename:${f.id}`,String(f.name)),this.bytes(user,`file:${f.id}`,f.data as Uint8Array),f.id);
        for (const r of db.prepare("SELECT * FROM reactions WHERE message_id=?").all(id)) db.prepare("UPDATE reactions SET emoji=? WHERE message_id=? AND reactor=?").run(this.text(user,`reaction:${id}:${r.reactor}`,String(r.emoji)),id,r.reactor);
      }
      for (const s of db.prepare("SELECT * FROM saved_messages WHERE user_id=?").all(user)) db.prepare("UPDATE saved_messages SET note=? WHERE user_id=? AND message_id=?").run(this.text(user,`note:${s.message_id}`,String(s.note)),user,s.message_id);
      db.prepare("DELETE FROM uploads WHERE user_id=?").run(user);
      db.prepare("UPDATE sends SET body_hash=? WHERE user_id=?").run(randomBytes(32).toString("hex"),user);
      db.prepare("DELETE FROM mcp_tokens WHERE user_id=?").run(user);
      db.prepare("DELETE FROM message_search WHERE user_id=?").run(user);
      db.exec("COMMIT");
    } catch(e) { db.exec("ROLLBACK"); throw e; }
    // Removes live SQLite/WAL remnants; cannot erase pre-existing infrastructure backups.
    db.exec("INSERT INTO message_search(message_search) VALUES('rebuild'); PRAGMA wal_checkpoint(TRUNCATE); VACUUM; PRAGMA wal_checkpoint(TRUNCATE);");
  }
}
export function encryptedBytes(bytes: Uint8Array) { return Buffer.from(bytes).subarray(0, PREFIX.length).toString() === PREFIX; }
