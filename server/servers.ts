import { queueHistory, historyStatus } from "./history-sync.ts";
import sharp from "sharp";
import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { Store, User } from "./store.ts";
import type { parseGroups } from "./groups.ts";

// Servers organize an account's channels; Signal membership remains authoritative.
export function serverRoutes(app: FastifyInstance, store: Store, refresh: (u: User) => Promise<ReturnType<typeof parseGroups>>) {
  const db = store.db;
  const fail = (statusCode: number, message: string): never => { throw Object.assign(Error(message), { statusCode }); };
  const input = z.object({ requestId: z.string().uuid().optional(), icon: z.string().max(400000).nullable().optional(), name: z.string().trim().min(1).max(80), channels: z.array(z.string().min(1).max(256)).max(200) });
  const owned = (owner: string, id: string) => db.prepare("SELECT * FROM servers WHERE id=? AND user_id=?").get(id, owner) ?? fail(404, "Server unavailable");
  const migrateWorkspace = (owner: string) => {
    if (db.prepare("SELECT 1 FROM server_migrations WHERE user_id=?").get(owner)) return;
    const channels = db.prepare("SELECT group_id FROM memberships WHERE user_id=? ORDER BY name").all(owner);
    if (!channels.length) return;
    db.exec("BEGIN");
    try {
      const id = randomUUID();
      db.prepare("INSERT INTO servers VALUES(?,?,?,?)").run(id, owner, "My server", 0);
      channels.forEach((g,i) => db.prepare("INSERT INTO server_channels VALUES(?,?,?,?)").run(id,owner,g.group_id,i));
      queueHistory(store,owner,id);
      db.prepare("INSERT INTO server_migrations VALUES(?)").run(owner);
      db.exec("COMMIT");
    } catch(e) { db.exec("ROLLBACK"); throw e; }
  };
  const present = (owner: string, row: any) => {
    const channels = db.prepare("SELECT c.group_id FROM server_channels c JOIN memberships m ON m.user_id=c.user_id AND m.group_id=c.group_id WHERE c.server_id=? AND c.user_id=? ORDER BY c.position").all(row.id, owner).map(c => String(c.group_id));
    const people = db.prepare("SELECT DISTINCT g.recipient AS id,g.number,COALESCE(n.name,'Signal member') AS name FROM server_channels c JOIN memberships m ON m.user_id=c.user_id AND m.group_id=c.group_id JOIN group_members g ON g.user_id=m.user_id AND g.group_id=m.group_id LEFT JOIN sender_names n ON n.user_id=g.user_id AND n.sender=g.recipient WHERE c.server_id=? AND c.user_id=? ORDER BY name,id").all(row.id, owner);
    return { history: historyStatus(store,owner,row.id), id: row.id, name: row.name, icon: db.prepare("SELECT image FROM server_icons WHERE server_id=?").get(row.id)?.image ?? null, channels, people };
  };
  app.get("/api/servers", async req => {
    await refresh(req.user);
    migrateWorkspace(req.user.id);
    for(const row of db.prepare("SELECT id FROM servers WHERE user_id=? AND id NOT IN (SELECT server_id FROM history_jobs)").all(req.user.id))queueHistory(store,req.user.id,String(row.id));
    return db.prepare("SELECT * FROM servers WHERE user_id=? ORDER BY created,id").all(req.user.id).map(row => present(req.user.id, row));
  });
  const save = async (req: any, existing: boolean) => {
    const value = input.parse(req.body), channels = [...new Set(value.channels)];
    const owner = req.user.id, id = existing ? req.params.id : value.requestId ?? randomUUID();
    const updating = existing || !!db.prepare("SELECT 1 FROM servers WHERE id=?").get(id);
    if (updating) owned(owner, id);
    let icon = value.icon;
    if (icon) {
      if (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(icon)) fail(400, "Choose a PNG, JPEG or WebP image");
      try {
        const bytes = await sharp(Buffer.from(icon.split(",")[1], "base64"), { limitInputPixels: 16000000 }).rotate().resize(128,128,{fit:"cover"}).webp({quality:85}).toBuffer();
        icon = "data:image/webp;base64," + bytes.toString("base64");
      } catch { fail(400, "This image could not be read"); }
    }
    const available = await refresh(req.user);
    if (channels.some(g => g.startsWith("dm:") || !available.some(a => a.id === g))) fail(403, "You must be a member of every Signal channel in this server");
    migrateWorkspace(owner);
    const oldChannels=db.prepare("SELECT group_id FROM server_channels WHERE server_id=? AND user_id=? ORDER BY group_id").all(id,owner).map(r=>String(r.group_id));
    const changed=JSON.stringify(oldChannels)!==JSON.stringify([...channels].sort());
    db.exec("BEGIN");
    try {
      db.prepare("INSERT OR IGNORE INTO server_migrations VALUES(?)").run(owner);
      if (updating) db.prepare("UPDATE servers SET name=? WHERE id=? AND user_id=?").run(value.name, id, owner);
      else db.prepare("INSERT INTO servers(id,user_id,name,created) VALUES(?,?,?,?)").run(id, owner, value.name, Date.now());
      if (icon !== undefined) {
        db.prepare("DELETE FROM server_icons WHERE server_id=?").run(id);
        if (icon) db.prepare("INSERT INTO server_icons VALUES(?,?)").run(id, icon);
      }
      db.prepare("DELETE FROM server_channels WHERE server_id=? AND user_id=?").run(id, owner);
      channels.forEach((g, i) => db.prepare("INSERT INTO server_channels VALUES(?,?,?,?)").run(id, owner, g, i));
      for (const g of available.filter(g => channels.includes(g.id))) {
        db.prepare("INSERT OR IGNORE INTO selected_groups VALUES(?,?,?)").run(owner, g.id, g.name);
        db.prepare("INSERT OR REPLACE INTO memberships VALUES(?,?,?)").run(owner, g.id, g.name);
        for (const member of g.members) {
          const recipient=member.uuid ?? member.number;
          if(recipient && member.number!==req.user.account)db.prepare("INSERT OR IGNORE INTO group_members VALUES(?,?,?,?)").run(owner,g.id,recipient,member.number??null);
        }
      }
      if(changed || !db.prepare("SELECT 1 FROM history_jobs WHERE server_id=?").get(id))queueHistory(store,owner,id);
      db.exec("COMMIT");
    } catch (e) { db.exec("ROLLBACK"); throw e; }
    return present(owner, owned(owner, id));
  };
  app.post("/api/servers", req => save(req, false));
  app.put("/api/servers/:id", req => save(req, true));
  app.delete("/api/servers/:id", async req => {
    const id = (req.params as any).id;
    owned(req.user.id, id);
    db.prepare("DELETE FROM servers WHERE id=? AND user_id=?").run(id, req.user.id);
    return { ok: true };
  });
}
