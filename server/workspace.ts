import {markRead} from "./read-sync.ts";
import type { FastifyInstance } from "fastify";
import { randomUUID, randomBytes } from "node:crypto";
import { z } from "zod";
import type { Store, User } from "./store.ts";
import { digest } from "./store.ts";
import { searchMessages, parseSearch } from "./search.ts";
import { safeUrl } from "./content.ts";
export function workspaceRoutes(
  app: FastifyInstance,
  store: Store,
  refresh: (u: User) => Promise<unknown>,
  present: (u: string, m: any) => any,
) {
  const fail = (code: number, message: string): never => {
    throw Object.assign(Error(message), { statusCode: code });
  };
  const ready = async (u: User) => {
    await refresh(u);
    store.prune();
  };
  const name = (u: string, id: string) =>
    id === store.user(u)?.account
      ? "You"
      : String(
          store.db
            .prepare(
              "SELECT name FROM sender_names WHERE user_id=? AND sender=?",
            )
            .get(u, id)?.name ?? "Signal member",
        );
  const groupName = (u: string, id: string) =>
    id.startsWith("dm:")
      ? name(u, id.slice(3))
      : String(
          store.db
            .prepare(
              "SELECT name FROM memberships WHERE user_id=? AND group_id=?",
            )
            .get(u, id)?.name ?? "Channel",
        );
  const display = (u: string, m: any) => ({
    ...present(u, m),
    groupName: groupName(u, m.group_id),
  });
  const owned = (u: User, id: string) => {
    const m = store.db
      .prepare("SELECT * FROM messages WHERE id=? AND user_id=?")
      .get(id, u.id);
    if (!m || !store.permitted(u.id, String(m.group_id)))
      return fail(404, "Message unavailable");
    return m;
  };
  const searchSchema = z.object({
    q: z.string().max(500).default(""),
    group: z.string().max(256).optional(),
    sender: z.string().max(100).optional(),
    after: z.coerce.number().int().positive().optional(),
    before: z.coerce.number().int().positive().optional(),
    has: z.enum(["file", "link"]).optional(),
    offset: z.coerce.number().int().min(0).max(100000).default(0),
  });
  app.get("/api/search", async (req) => {
    await ready(req.user);
    const input = searchSchema.parse(req.query),
      result = searchMessages(store, req.user.id, input);
    return {
      ...result,
      messages: result.messages.map((m) => display(req.user.id, m)),
    };
  });
  app.get("/api/people", async (req) => {
    await ready(req.user);
    const q = z
      .object({ q: z.string().max(200).default("") })
      .parse(req.query)
      .q.toLowerCase();
    return store.db
      .prepare("SELECT DISTINCT recipient FROM group_members WHERE user_id=?")
      .all(req.user.id)
      .map((r) => {
        const id = String(r.recipient),
          personName = name(req.user.id, id),
          channels = store.db
            .prepare(
              "SELECT m.group_id AS id,m.name FROM memberships m JOIN group_members g ON g.group_id=m.group_id AND g.user_id=m.user_id WHERE m.user_id=? AND g.recipient=?",
            )
            .all(req.user.id, id);
        const stats = store.db
          .prepare(
            "SELECT count(*) AS messages,max(timestamp) AS lastActive FROM messages WHERE user_id=? AND (sender=? OR group_id=?)",
          )
          .get(req.user.id, id, "dm:" + id);
        return {
          id,
          name: personName,
          avatar: "/api/direct/avatar?recipient=" + encodeURIComponent(id),
          channels,
          ...stats,
          sharedImage: !!store.db
            .prepare("SELECT 1 FROM shared_people WHERE person_id=?")
            .get(id.toLowerCase()),
        };
      })
      .filter(
        (p) =>
          !q ||
          p.name.toLowerCase().includes(q) ||
          p.channels.some((c) => String(c.name).toLowerCase().includes(q)),
      )
      .sort(
        (a: any, b: any) =>
          (b.lastActive ?? 0) - (a.lastActive ?? 0) ||
          a.name.localeCompare(b.name),
      );
  });
  app.get("/api/people/:id", async (req) => {
    await ready(req.user);
    const id = z
      .string()
      .max(100)
      .parse((req.params as any).id);
    if (!store.peer(req.user.id, id)) return fail(404, "Person unavailable");
    const messages = store.db
      .prepare(
        "SELECT * FROM messages WHERE user_id=? AND (sender=? OR group_id=?) ORDER BY timestamp DESC LIMIT 60",
      )
      .all(req.user.id, id, "dm:" + id);
    return {
      id,
      name: name(req.user.id, id),
      messages: messages.map((m) => display(req.user.id, m)),
    };
  });
  app.get("/api/catch-up", async (req) => {
    await ready(req.user);
    const days = z
        .object({ days: z.coerce.number().int().min(1).max(30).default(1) })
        .parse(req.query).days,
      now = Date.now();
    const messages = store.db
      .prepare(
        "SELECT m.* FROM messages m LEFT JOIN read_state r ON r.user_id=m.user_id AND r.group_id=m.group_id WHERE m.user_id=? AND m.outgoing=0 AND m.timestamp>MAX(COALESCE(r.last_read,0),?) ORDER BY m.timestamp DESC LIMIT 501",
      )
      .all(req.user.id, now - days * 86400000);
    return {
      through: now,
      truncated: messages.length > 500,
      messages: messages.slice(0, 500).map((m) => display(req.user.id, m)),
      due: store.db
        .prepare(
          "SELECT count(*) n FROM saved_messages WHERE user_id=? AND state<>'done' AND due IS NOT NULL AND due<=?",
        )
        .get(req.user.id, now)!.n,
    };
  });
  app.get("/api/read",async req=>{
    const {group}=z.object({group:z.string().min(1).max(256)}).parse(req.query);
    await ready(req.user);
    if(!store.permitted(req.user.id,group))return fail(403,"Conversation unavailable");
    const pending=store.db.prepare("SELECT COUNT(*) n FROM signal_read_delivery d JOIN messages m ON m.id=d.message_id WHERE m.user_id=? AND m.group_id=? AND d.state='pending'").get(req.user.id,group)!.n;
    const synced=store.db.prepare("SELECT MAX(m.timestamp) n FROM signal_read_delivery d JOIN messages m ON m.id=d.message_id WHERE m.user_id=? AND m.group_id=? AND d.state='done'").get(req.user.id,group)!.n;
    return {lastRead:Number(store.db.prepare("SELECT last_read FROM read_state WHERE user_id=? AND group_id=?").get(req.user.id,group)?.last_read??0),signalPending:Number(pending),signalSyncedThrough:Number(synced??0)};
  });
  app.post("/api/read", async (req) => {
    await ready(req.user);
    const { group, through } = z
      .object({
        group: z.string().max(256).optional(),
        through: z.number().int().positive(),
      })
      .parse(req.body);
    if (through > Date.now() + 1000) return fail(400, "Invalid read time");
    const groups = group
      ? [group]
      : store.db
          .prepare("SELECT DISTINCT group_id FROM messages WHERE user_id=?")
          .all(req.user.id)
          .map((r) => String(r.group_id));
    for (const g of groups) {
      if (!store.permitted(req.user.id, g))
        return fail(403, "Conversation unavailable");
      markRead(store,req.user.id,g,through);
    }
    return { ok: true };
  });
  app.get("/api/saved", async (req) => {
    await ready(req.user);
    return store.db
      .prepare(
        "SELECT m.*,s.state,s.due,s.note,s.created AS savedAt FROM saved_messages s JOIN messages m ON m.id=s.message_id WHERE s.user_id=? AND m.user_id=? ORDER BY CASE WHEN s.state='done' THEN 1 ELSE 0 END,COALESCE(s.due,9223372036854775807),s.created DESC",
      )
      .all(req.user.id, req.user.id)
      .map((m) => ({
        ...display(req.user.id, m),
        state: m.state,
        due: m.due,
        note: m.note,
        savedAt: m.savedAt,
      }));
  });
  app.put("/api/saved/:id", async (req) => {
    await ready(req.user);
    const m = owned(req.user, (req.params as any).id),
      input = z
        .object({
          state: z.enum(["saved", "waiting", "done"]).default("saved"),
          due: z.number().int().positive().nullable().default(null),
          note: z.string().max(1000).default(""),
        })
        .parse(req.body);
    store.db
      .prepare(
        "INSERT INTO saved_messages VALUES(?,?,?,?,?,?) ON CONFLICT(user_id,message_id) DO UPDATE SET state=excluded.state,due=excluded.due,note=excluded.note",
      )
      .run(req.user.id, m.id, input.state, input.due, store.vault.text(req.user.id, `note:${m.id}`, input.note), Date.now());
    return { ok: true };
  });
  app.delete("/api/saved/:id", async (req) => {
    store.db
      .prepare("DELETE FROM saved_messages WHERE user_id=? AND message_id=?")
      .run(req.user.id, (req.params as any).id);
    return { ok: true };
  });
  app.get("/api/library", async (req) => {
    await ready(req.user);
    const { q, kind, offset } = z
        .object({
          q: z.string().max(500).default(""),
          kind: z
            .enum(["all", "links", "files", "images", "audio", "video"])
            .default("all"),
          offset: z.coerce.number().int().min(0).default(0),
        })
        .parse(req.query),
      user = req.user.id;
    const messages = store.db
      .prepare(
        "SELECT m.* FROM messages m WHERE m.user_id=? AND (m.body LIKE '%http%' OR EXISTS(SELECT 1 FROM files f WHERE f.message_id=m.id) OR EXISTS(SELECT 1 FROM message_meta j WHERE j.message_id=m.id AND json_array_length(json_extract(j.json,'$.previews'))>0)) ORDER BY timestamp DESC LIMIT 10001",
      )
      .all(user);
    const resources = new Map<string, any>();
    for (const m of messages.slice(0, 10000)) {
      const source = {
        id: m.id,
        groupId: m.group_id,
        groupName: groupName(user, String(m.group_id)),
        senderName: name(user, String(m.sender)),
        timestamp: m.timestamp,
      };
      const metadata = store.db
          .prepare("SELECT json FROM message_meta WHERE message_id=?")
          .get(m.id),
        previews = metadata
          ? (JSON.parse(String(metadata.json)).previews ?? [])
          : [];
      const urls = [
        ...String(m.body).matchAll(/https?:\/\/[^\s<>\uFFFC]+/g),
      ].map((x) => x[0].replace(/[.,!?;:)]+$/, ""));
      for (const raw of new Set([
        ...urls,
        ...previews.map((p: any) => p.url),
      ])) {
        const url = safeUrl(raw);
        if (!url) continue;
        const p = previews.find((p: any) => p.url === url),
          key = "link:" + url,
          old = resources.get(key);
        if (old) {
          if (old.sources.length < 10) old.sources.push(source);
          old.count++;
          continue;
        }
        resources.set(key, {
          id: key,
          kind: "links",
          title: p?.title || new URL(url).hostname,
          url,
          description: p?.description ?? "",
          count: 1,
          sources: [source],
        });
      }
      for (const f of store.db
        .prepare(
          "SELECT id,name,mime,length(data) size FROM files WHERE message_id=?",
        )
        .all(m.id)) {
        const type = String(f.mime).split("/")[0],
          kind =
            type === "image"
              ? "images"
              : type === "audio"
                ? "audio"
                : type === "video"
                  ? "video"
                  : "files";
        resources.set("file:" + f.id, {
          id: "file:" + f.id,
          kind,
          title: f.name,
          url: "/api/files/" + f.id,
          size: f.size,
          mime: f.mime,
          count: 1,
          sources: [source],
        });
      }
    }
    const all = [...resources.values()].filter(
      (r) =>
        (kind === "all" ||
          r.kind === kind ||
          (kind === "files" && r.kind !== "links")) &&
        (!q ||
          (
            r.title +
            " " +
            r.url +
            " " +
            (r.description ?? "") +
            " " +
            r.sources
              .map((s: any) => s.senderName + " " + s.groupName)
              .join(" ")
          )
            .toLowerCase()
            .includes(q.toLowerCase())),
    );
    return {
      items: all.slice(offset, offset + 50),
      total: all.length,
      hasMore: offset + 50 < all.length,
      truncated: messages.length > 10000,
    };
  });
}
