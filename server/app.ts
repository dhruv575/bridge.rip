import {waitForChange} from "./changeWait.ts";
import { ownSignalIds } from "./self-identity.ts";
import {catalogRoutes} from "./catalog.ts";
import {collectionRoutes} from "./collection.ts";
import {ReadSync,ingestReadSync} from "./read-sync.ts";
import { historySyncRoutes } from "./history-sync.ts";
import { previewRoutes } from "./link-previews.ts";
import { pairingRoutes } from "./pairing.ts";
import { encryptedBytes } from "./vault.ts";
import { nacl, decodeBase64 } from "../shared/vaultCrypto.ts";
import Fastify from "fastify";
import cookie from "@fastify/cookie";
import rateLimit from "@fastify/rate-limit";
import staticFiles from "@fastify/static";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { z } from "zod";
import QRCode from "qrcode";
import { Store, digest, type User } from "./store.ts";
import { Signal, type SignalPort } from "./signal.ts";
import { ingest } from "./ingest.ts";
import {
  receiveMedia,
  normalizePhoto,
  sweepSpool,
  MAX_PHOTO_BYTES,
} from "./media.ts";
import { fileRoutes, saveFile, MAX_FILE_BYTES } from "./files.ts";
import { safeUrl } from "./content.ts";
import { parseGroups } from "./groups.ts";
import { mcpRoutes } from "./mcp.ts";
import { workspaceRoutes } from "./workspace.ts";
import { serverRoutes } from "./servers.ts";
import { engagementRoutes } from "./engagement.ts";
import { reactionSummary, quoteSummary } from "./message-context.ts";
import { historyBatch, importHistory } from "./history.ts";
import { PushDelivery, notificationRoutes } from "./notifications.ts";

declare module "fastify" {
  interface FastifyRequest {
    user: User;
  }
}
const groupId = z.string().min(1).max(256);
export async function createApp(options: {
  dir: string;
  signal?: SignalPort;
  origin?: string;
  additionalOrigins?: string[];
  allowLegacyStorageForTests?: boolean;
}) {
  if (options.allowLegacyStorageForTests && process.env.NODE_ENV === "production") throw Error("Plaintext test mode is forbidden in production");
  const store = new Store(options.dir, options.allowLegacyStorageForTests);
  const pushDelivery = new PushDelivery(store);
  const selfIdentities = new Map<string, { account: string; ids: string[] }>();
  let closing = false;
  const mediaTasks = new Map<string, Promise<void>>();
  const receive = (user: string, event: any) => {
    if(event?.envelope?.syncMessage?.readMessages){ingestReadSync(store,user,event);if(!event.envelope.dataMessage&&!event.envelope.syncMessage.sentMessage)return;}
    const task = (mediaTasks.get(user) ?? Promise.resolve())
      .then(() => receiveMedia(store, user, event, id => pushDelivery.enqueue(user, id, event)))
      .catch(() => {});
    mediaTasks.set(user, task);
    void task.finally(() => {
      if (mediaTasks.get(user) === task) mediaTasks.delete(user);
    });
  };
  const signal = options.signal ?? new Signal(options.dir, receive);
  const readSync=new ReadSync(store,signal,user=>{const owner=store.user(user);return owner?refresh(owner):Promise.reject(Error("Account unavailable"));});
  const readTimer=setInterval(()=>void readSync.flush().catch(()=>{}),2000);readTimer.unref();
  const pushTimer=setInterval(()=>void pushDelivery.flush().catch(()=>{}),2000);pushTimer.unref();
  const app = Fastify({ logger: false, bodyLimit: 32000, trustProxy: false });
  const origin =
    options.origin ?? process.env.PUBLIC_ORIGIN ?? "http://localhost:4310";
  const allowedOrigins = new Set([origin, ...(options.additionalOrigins ?? (process.env.ADDITIONAL_ORIGINS ?? "").split(",").filter(Boolean))]);
  await app.register(cookie);
  // Media bursts must not exhaust the allowance for messaging and navigation.
  const isMediaRead = (req: { method: string; routeOptions: { url?: string } }) =>
    req.method === "GET" && /^\/api\/(photos\/|files\/|collection\/.*\/media$|catalog\/.*\/(media|thumbnail)$|.*\/avatar$)/.test(req.routeOptions.url ?? "");
  await app.register(rateLimit, {
    max: req => isMediaRead(req) ? 600 : 180,
    timeWindow: "1 minute", hook: "preHandler",
    keyGenerator: req => `${req.user?.id ?? req.ip}:${isMediaRead(req) ? "media" : "api"}`,
  });
  app.decorateRequest("user");
  app.addHook("onRequest", async (req, reply) => {
    reply
      .header("Cache-Control", "no-store")
      .header("X-Content-Type-Options", "nosniff")
      .header("Referrer-Policy", "no-referrer");
    reply.header(
      "Content-Security-Policy",
      "default-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; style-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
    );
    if (req.headers.origin && !allowedOrigins.has(req.headers.origin))
      return reply.code(403).send({ error: "Origin not allowed" });
    const route = req.routeOptions.url ?? "";
    if (
      !route.startsWith("/api/") ||
      route === "/api/health" ||
      route === "/api/session" ||
      route === "/api/pairing/redeem"
    )
      return;
    const bearer = req.headers.authorization?.startsWith("Bearer ")
      ? req.headers.authorization.slice(7)
      : undefined;
    const sourceRoute=route==="/api/history-source/job"||route==="/api/history-source/batch";
    const sourceUser=sourceRoute && bearer ? store.db.prepare("SELECT u.* FROM users u JOIN history_sources s ON s.user_id=u.id WHERE s.hash=? AND s.expires>?").get(digest(bearer),Date.now()) as User|undefined : undefined;
    const user = sourceRoute ? sourceUser :
      store.session(bearer ?? req.cookies.session ?? "") ??
      (route === "/api/mcp" && bearer
        ? (store.db
            .prepare(
              "SELECT u.* FROM users u JOIN mcp_tokens t ON t.user_id=u.id WHERE t.hash=? AND t.expires>?",
            )
            .get(digest(bearer), Date.now()) as User | undefined)
        : undefined);
    if (!user)
      return reply.code(401).send({ error: "Connect Signal to continue" });
    req.user = user;
    if (store.vault.key(user.id) && (route === "/api/search" || route === "/api/library" || route === "/api/mcp" || (route === "/api/mcp/tokens" && req.method === "POST")))
      return reply.code(409).send({ error: "Encrypted history is searched on your device. Server-side assistant access is unavailable." });
  });
  app.setErrorHandler((error, _req, reply) => {
    if (error instanceof z.ZodError)
      return reply.code(400).send({ error: "Invalid input" });
    const e = error as Error & { statusCode?: number };
    return reply.code(e.statusCode ?? 503).send({
      error:
        e.statusCode && e.statusCode < 500
          ? e.message
          : "Signal or storage is unavailable. Check the connection. A send may be unconfirmed; do not blindly resend.",
    });
  });
  const fail = (statusCode: number, message: string): never => {
    throw Object.assign(new Error(message), { statusCode });
  };
  const refreshing = new Map<string,Promise<ReturnType<typeof parseGroups>>>();
  const membershipSnapshots=new Map<string,string>();
  function refresh(user:User) {
    const pending=refreshing.get(user.id);if(pending)return pending;
    const task=refreshNow(user).finally(()=>{if(refreshing.get(user.id)===task)refreshing.delete(user.id);});
    refreshing.set(user.id,task);return task;
  }
  async function refreshNow(user: User) {
    if (!user.account) return [];
    if (!store.vault.key(user.id) && !store.vault.allowLegacy) throw Object.assign(Error("Unlock encrypted history first"), { statusCode: 428 });
    const groups = parseGroups(
      await signal.call(user.id, "listGroups", { account: user.account }, 10000),
    );
    if (closing) return [];
    const joined = groups.filter(
      (g) => g.isMember && !g.isBlocked && !g.isTerminated,
    );
    const ids = ownSignalIds(user.account, joined).sort();
    const previousSelf = selfIdentities.get(user.id);
    if (previousSelf?.account !== user.account || JSON.stringify(previousSelf.ids) !== JSON.stringify(ids)) {
      // Re-present existing metadata after learning self aliases, including after
      // a server restart: clients may have persisted the old fallback label.
      const affected = [...new Set([...ids, ...(previousSelf?.ids ?? [])])];
      store.db.prepare(`INSERT INTO message_changes(user_id,group_id,message_id,created)
        SELECT m.user_id,m.group_id,m.id,? FROM messages m JOIN message_meta meta ON meta.message_id=m.id WHERE m.user_id=?
        AND EXISTS (SELECT 1 FROM json_each(meta.json,'$.mentions') mention WHERE json_extract(mention.value,'$.recipient') IN (SELECT value FROM json_each(?)))`).run(Date.now(), user.id, JSON.stringify(affected));
      selfIdentities.set(user.id, { account: user.account, ids });
    }
    const selected=new Set(store.db.prepare("SELECT group_id FROM selected_groups WHERE user_id=? ORDER BY group_id").all(user.id).map(r=>String(r.group_id)));
    const membershipSignature=JSON.stringify([user.account,[...selected],joined]);
    // Still query Signal on every authorization check. Only skip identical
    // SQLite rewrites; never cache a positive authorization across requests.
    if(membershipSnapshots.get(user.id)===membershipSignature)return joined;
    store.db.exec("BEGIN");
    try {
      store.db.prepare("DELETE FROM memberships WHERE user_id=?").run(user.id);
      store.db
        .prepare("DELETE FROM group_members WHERE user_id=?")
        .run(user.id);
      for (const g of joined) {
        if (!selected.has(g.id)) continue;
        store.db
          .prepare("INSERT INTO memberships VALUES(?,?,?)")
          .run(user.id, g.id, g.name);
        for (const member of g.members) {
          const recipient = member.uuid ?? member.number;
          if (!recipient || member.number === user.account) continue;
          store.db
            .prepare("INSERT OR IGNORE INTO group_members VALUES(?,?,?,?)")
            .run(user.id, g.id, recipient, member.number ?? null);
        }
      }
      store.pruneAccess(user.id);
      store.db.prepare("DELETE FROM server_channels WHERE user_id=? AND group_id NOT IN (SELECT group_id FROM memberships WHERE user_id=?)").run(user.id, user.id);
      store.db.exec("COMMIT");
      membershipSnapshots.set(user.id,membershipSignature);
    } catch (e) {
      store.db.exec("ROLLBACK");
      throw e;
    }
    return joined;
  }
  function personName(user: string, recipient: string) {
    const account = store.user(user)?.account;
    const self = selfIdentities.get(user);
    if (account && (recipient === account || (self?.account === account && self.ids.includes(recipient)))) return "You";
    return String(
      store.db
        .prepare("SELECT name FROM sender_names WHERE user_id=? AND sender=?")
        .get(user, recipient)?.name ??
        (/^\+\d+$/.test(recipient) ? recipient : "Signal member"),
    );
  }
  fileRoutes(app, store, refresh);
  notificationRoutes(app, store);
  collectionRoutes(app, store);
  catalogRoutes(app, store);
  pairingRoutes(app, store);
  engagementRoutes(app, store, signal, refresh, presentMessage);
  workspaceRoutes(app, store, refresh, presentMessage);
  serverRoutes(app, store, refresh);
  historySyncRoutes(app, store, refresh);
  mcpRoutes(app, store, refresh, presentMessage);
  app.get("/api/members", async (req) => {
    const group = z
      .object({ group: groupId.optional() })
      .parse(req.query).group;
    await refresh(req.user);
    void refreshNames(req.user).catch(() => {});
    if (group && !store.permitted(req.user.id, group))
      return fail(403, "Conversation unavailable");
    const rows = group?.startsWith("dm:")
      ? [store.peer(req.user.id, group.slice(3))!]
      : store.db
          .prepare(
            "SELECT DISTINCT recipient,number FROM group_members WHERE user_id=? AND (? IS NULL OR group_id=?)",
          )
          .all(req.user.id, group ?? null, group ?? null);
    return rows
      .map((r: any) => ({
        id: r.recipient,
        number: r.number,
        name: personName(req.user.id, r.recipient),
        avatar:
          "/api/direct/avatar?recipient=" + encodeURIComponent(r.recipient),
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  });
  app.post("/api/direct", async (req) => {
    const { recipient } = z
      .object({ recipient: z.string().min(1).max(100) })
      .parse(req.body);
    await refresh(req.user);
    const peer = store.peer(req.user.id, recipient);
    if (!peer) return fail(403, "No selected channel in common");
    store.db
      .prepare("INSERT OR IGNORE INTO direct_chats VALUES(?,?)")
      .run(req.user.id, peer.recipient);
    return { id: "dm:" + peer.recipient };
  });
  app.get("/api/direct/avatar", async (req, reply) => {
    const { recipient } = z
      .object({ recipient: z.string().min(1).max(100) })
      .parse(req.query);
    await refresh(req.user);
    const peer = store.peer(req.user.id, recipient);
    if (!peer) return fail(404, "Picture unavailable");
    try {
      const photo = await profilePhoto(req.user, peer.recipient);
      if (
        !store.peer(req.user.id, recipient) ||
        !store.session(
          req.headers.authorization?.slice(7) ?? req.cookies.session ?? "",
        )
      )
        return fail(404, "Picture unavailable");
      return reply
        .header("Cross-Origin-Resource-Policy", "same-origin")
        .type("image/webp")
        .send(photo.data);
    } catch {
      return reply.code(404).send({ error: "Picture unavailable" });
    }
  });
  app.get("/api/health", async () => ({ ok: true, version: "0.2.0" }));
  app.post(
    "/api/session",
    { config: { rateLimit: { max: 5, timeWindow: "1 hour" } } },
    async (req, reply) => {
      const input = z
        .object({ consent: z.literal(true), native: z.boolean().optional(), explicitServer: z.boolean().optional() })
        .parse(req.body);
      const current = store.session(req.cookies.session ?? "");
      if (current && !input.native) return { ok: true };
      const id = store.addDevice();
      // New accounts explicitly create their first server. Legacy accounts still migrate.
      if(input.explicitServer)store.db.prepare("INSERT OR IGNORE INTO server_migrations VALUES(?)").run(id);
      const token = store.issueSession(id);
      if (!input.native)
        reply.setCookie("session", token, {
          httpOnly: true,
          secure: origin.startsWith("https:"),
          sameSite: "strict",
          path: "/",
          maxAge: 30 * 86400,
        });
      return { ok: true, ...(input.native ? { token } : {}) };
    },
  );
  app.post("/api/logout", async (req, reply) => {
    const token =
      req.headers.authorization?.slice(7) ?? req.cookies.session ?? "";
    store.db.prepare("DELETE FROM sessions WHERE hash=?").run(digest(token));
    const remaining = store.db.prepare("SELECT 1 FROM sessions WHERE user_id=? AND expires>? LIMIT 1").get(req.user.id, Date.now());
    if (!remaining) {
      store.db.prepare("DELETE FROM mcp_tokens WHERE user_id=?").run(req.user.id);
      store.db.prepare("DELETE FROM history_sources WHERE user_id=?").run(req.user.id);
      signal.stop?.(req.user.id);
    }
    reply.clearCookie("session", { path: "/" });
    return { ok: true };
  });
  const links = new Map<
    string,
    { status: string; qr?: string; error?: string }
  >();
  app.get("/api/me", async (req) => ({
    id: req.user.id,
    selfIds: req.user.account ? (selfIdentities.get(req.user.id)?.account === req.user.account ? selfIdentities.get(req.user.id)!.ids : [req.user.account]) : [],
    vaultKey: store.vault.key(req.user.id) ?? null,
    name: "Signal",
    linked: !!req.user.account,
    link: links.get(req.user.id) ?? null,
  }));
  app.post("/api/vault", async (req) => {
    const { publicKey } = z.object({ publicKey: z.string().length(44) }).parse(req.body);
    const bytes = decodeBase64(publicKey);
    if (bytes.length !== 32 || nacl.scalarMult(nacl.randomBytes(32), bytes).every(b => b === 0)) return fail(400, "Invalid history public key");
    store.vault.migrate(req.user.id, publicKey);
    return { ok: true };
  });
  app.get("/api/vault/messages", async (req) => {
    await refresh(req.user);
    store.prune();
    const { after } = z.object({ after: z.string().max(100).default("") }).parse(req.query);
    const rows = store.db.prepare("SELECT * FROM messages WHERE user_id=? AND id>? ORDER BY id LIMIT 1001").all(req.user.id, after);
    return { messages: rows.slice(0,1000).filter(m => store.permitted(req.user.id,String(m.group_id))).map(m => ({ ...presentMessage(req.user.id,m), groupName: store.db.prepare("SELECT name FROM memberships WHERE user_id=? AND group_id=?").get(req.user.id,m.group_id)?.name ?? "Direct message" })), next: rows.length > 1000 ? rows[999].id : null };
  });
  // Search pages contain only encrypted text/file names and routing metadata.
  // Search terms remain on the client. Recent pages can render immediately.
  app.get("/api/vault/search-page",async req=>{
    const {group,groups:scopeJson,before,beforeId,limit}=z.object({groups:z.string().max(50000).optional(),group:z.string().max(256).optional(),before:z.coerce.number().optional(),beforeId:z.string().max(128).default(""),limit:z.coerce.number().int().min(1).max(500).default(100)}).parse(req.query);
    await refresh(req.user);store.prune();
    if(group&&!store.permitted(req.user.id,group))return fail(403,"Conversation unavailable");
    const scopeIds=scopeJson===undefined?undefined:z.array(z.string().max(256)).max(1000).parse(JSON.parse(scopeJson));
    const params:any[]=[req.user.id];let where="user_id=?";
    if(scopeIds){where+=" AND group_id IN ("+scopeIds.map(()=>"?").join(",")+")";params.push(...scopeIds);}
    if(group){where+=" AND group_id=?";params.push(group);}
    if(before!==undefined){where+=" AND (timestamp<? OR (timestamp=? AND id<?))";params.push(before,before,beforeId);}
    const rows=store.db.prepare(`SELECT * FROM messages WHERE ${where} ORDER BY timestamp DESC,id DESC LIMIT ${limit+1}`).all(...params);
    const page=rows.slice(0,limit),allowed=page.filter(m=>store.permitted(req.user.id,String(m.group_id)));
    const names=Object.fromEntries(store.db.prepare("SELECT sender,name FROM sender_names WHERE user_id=?").all(req.user.id).map(r=>[String(r.sender),r.name]));
    const groups=Object.fromEntries(store.db.prepare("SELECT group_id,name FROM memberships WHERE user_id=?").all(req.user.id).map(r=>[String(r.group_id),r.name]));
    const files=new Map<string,any[]>();
    if(allowed.length)for(const f of store.db.prepare(`SELECT id,message_id,name,mime FROM files WHERE message_id IN (${allowed.map(()=>"?").join(",")})`).all(...allowed.map(m=>m.id))){const list=files.get(String(f.message_id))??[];list.push({id:f.id,name:f.name,mime:f.mime,url:"/api/files/"+f.id});files.set(String(f.message_id),list);}
    const messages=allowed.map(m=>({id:m.id,groupId:m.group_id,groupName:groups[String(m.group_id)]??"Direct message",sender:m.sender,senderName:names[String(m.sender)]??m.sender,body:m.body,timestamp:m.timestamp,expires:m.expires,outgoing:m.outgoing,files:files.get(String(m.id))??[]}));
    return {...vaultRevision(req.user.id),messages,next:rows.length>limit?{before:page.at(-1)!.timestamp,beforeId:page.at(-1)!.id}:null};
  });
  function vaultRevision(owner:string) {
    const revision=store.db.prepare("SELECT revision FROM vault_versions WHERE user_id=?").get(owner)?.revision??0;
    const names=digest(JSON.stringify([
      store.db.prepare("SELECT group_id,name FROM memberships WHERE user_id=? ORDER BY group_id").all(owner),
      store.db.prepare("SELECT sender,name FROM sender_names WHERE user_id=? ORDER BY sender").all(owner),
    ]));
    const floor=Number(store.db.prepare("SELECT COALESCE(MAX(revision),0) n FROM message_change_floors WHERE user_id=?").get(owner)!.n);
    const cursor=Math.max(floor,Number(store.db.prepare("SELECT COALESCE(MAX(revision),0) n FROM message_changes WHERE user_id=?").get(owner)!.n));
    return {id:owner,revision:`${revision}:${names}`,cursor};
  }
  app.get("/api/vault/revision", async (req) => {
    await refresh(req.user);store.prune();
    return vaultRevision(req.user.id);
  });
  app.get("/api/vault/changes",async req=>{
    const {cursor}=z.object({cursor:z.coerce.number().int().nonnegative()}).parse(req.query);
    await refresh(req.user);store.prune();
    const version=vaultRevision(req.user.id);
    const floor=Number(store.db.prepare("SELECT COALESCE(MAX(revision),0) n FROM message_change_floors WHERE user_id=?").get(req.user.id)!.n);
    if(cursor<floor||cursor>version.cursor)return {...version,reset:true,messages:[],removed:[],hasMore:false};
    const changes=store.db.prepare("SELECT revision,message_id FROM message_changes WHERE user_id=? AND revision>? ORDER BY revision LIMIT 1001").all(req.user.id,cursor);
    const page=changes.slice(0,1000),messages:any[]=[],removed:string[]=[];
    for(const id of new Set(page.map(r=>String(r.message_id)))) {
      const m=store.db.prepare("SELECT * FROM messages WHERE user_id=? AND id=?").get(req.user.id,id);
      if(m&&store.permitted(req.user.id,String(m.group_id)))messages.push(presentMessage(req.user.id,m));else removed.push(id);
    }
    return {...version,cursor:page.length?Number(page.at(-1)!.revision):version.cursor,reset:false,hasMore:changes.length>1000,messages,removed,
      names:Object.fromEntries(store.db.prepare("SELECT sender,name FROM sender_names WHERE user_id=?").all(req.user.id).map(r=>[r.sender,r.name])),
      groups:Object.fromEntries(store.db.prepare("SELECT group_id,name FROM memberships WHERE user_id=?").all(req.user.id).map(r=>[r.group_id,r.name]))};
  });
  app.post(
    "/api/link",
    { config: { rateLimit: { max: 3, timeWindow: "5 minutes" } } },
    async (req) => {
      z.object({ consent: z.literal(true) }).parse(req.body);
      if (!store.vault.key(req.user.id) && !store.vault.allowLegacy) return fail(428, "Set up encrypted history before linking Signal");
      if (req.user.account) return fail(409, "Already linked");
      if (
        ["waiting", "starting"].includes(links.get(req.user.id)?.status ?? "")
      )
        return fail(409, "A QR code is already waiting");
      links.set(req.user.id, { status: "starting" });
      try {
        const { deviceLinkUri } = z
          .object({ deviceLinkUri: z.string().startsWith("sgnl://") })
          .parse(await signal.call(req.user.id, "startLink"));
        const qr = await QRCode.toDataURL(deviceLinkUri, {
          width: 280,
          margin: 2,
        });
        links.set(req.user.id, { status: "waiting", qr });
        void signal
          .call(
            req.user.id,
            "finishLink",
            { deviceLinkUri, deviceName: "Coslack" },
            180000,
          )
          .then(async (result) => {
            if (closing) return;
            const account = result.number ?? result.aci;
            if (typeof account !== "string")
              throw new Error("Invalid provisioning result");
            store.db
              .prepare("UPDATE users SET account=? WHERE id=?")
              .run(account, req.user.id);
            links.set(req.user.id, { status: "linked" });
            await signal.call(req.user.id, "sendSyncRequest", { account });
          })
          .catch(() => {
            if (closing) return;
            if (!store.user(req.user.id)?.account) signal.stop?.(req.user.id);
            links.set(req.user.id, {
              status: store.user(req.user.id)?.account ? "linked" : "error",
              error:
                "Link expired or sync failed. Refresh and check your Signal linked devices.",
            });
          });
        return { status: "waiting", qr };
      } catch (e) {
        signal.stop?.(req.user.id);
        links.set(req.user.id, {
          status: "error",
          error: "Could not reach Signal. Please try again.",
        });
        throw e;
      }
    },
  );
  app.get("/api/updates",async(req,reply)=>{
    const {cursor,wait}=z.object({cursor:z.coerce.number().int().nonnegative().optional(),wait:z.coerce.number().int().min(0).max(15000).default(0)}).parse(req.query);
    const revision=()=>Number(store.db.prepare("SELECT revision FROM vault_versions WHERE user_id=?").get(req.user.id)?.revision??0);
    const canceled=new AbortController(),cancel=()=>canceled.abort();
    reply.raw.on("close",cancel);
    try{if(cursor!==undefined)await waitForChange(()=>closing||revision()!==cursor,canceled.signal,wait);}
    finally{reply.raw.off("close",cancel);}
    if(closing||canceled.signal.aborted)return reply.code(204).send();
    if(!store.session(req.headers.authorization?.slice(7)??req.cookies.session??""))return fail(401,"Connect Signal to continue");
    return {cursor:revision()};
  });
  function chatCursor(user:string,group:string){
    return Math.max(Number(store.db.prepare("SELECT revision FROM message_change_floors WHERE user_id=? AND group_id=?").get(user,group)?.revision??0),Number(store.db.prepare("SELECT COALESCE(MAX(revision),0) n FROM message_changes WHERE user_id=? AND group_id=?").get(user,group)?.n??0));
  }
  app.get("/api/groups", async (req) => {
    await refresh(req.user);
    store.prune();
    const channels = store.db
      .prepare("SELECT group_id AS id,name FROM memberships WHERE user_id=?")
      .all(req.user.id)
      .map((g) => ({
        id: String(g.id),
        name: String(g.name),
        kind: "group",
        avatar: "/api/groups/avatar?group=" + encodeURIComponent(String(g.id)),
      }));
    const direct = store.db
      .prepare(
        "SELECT 'dm:'||recipient AS id,recipient FROM direct_chats WHERE user_id=?",
      )
      .all(req.user.id)
      .map((g) => ({
        id: String(g.id),
        kind: "direct",
        name: personName(req.user.id, String(g.recipient)),
        avatar:
          "/api/direct/avatar?recipient=" +
          encodeURIComponent(String(g.recipient)),
      }));
    const unread=new Map(store.db.prepare(`SELECT m.group_id, COUNT(*) AS unread, MAX(m.timestamp) AS lastIncoming
      FROM messages m LEFT JOIN read_state r ON r.user_id=m.user_id AND r.group_id=m.group_id
      WHERE m.user_id=? AND m.outgoing=0 AND m.timestamp>COALESCE(r.last_read,0)
      AND (m.expires IS NULL OR m.expires>?) GROUP BY m.group_id`).all(req.user.id,Date.now()).map(r=>[String(r.group_id),{unread:Number(r.unread),lastIncoming:Number(r.lastIncoming)}]));
    return [...channels, ...direct]
      .map((g) => ({
        ...g,
        ...(unread.get(g.id)??{unread:0}),
        cursor:chatCursor(req.user.id,g.id),
        ...store.db
          .prepare(
            "SELECT body AS preview,timestamp AS updated FROM messages WHERE user_id=? AND group_id=? ORDER BY timestamp DESC LIMIT 1",
          )
          .get(req.user.id, g.id),
      }))
      .sort(
        (a: any, b: any) =>
          (b.updated ?? 0) - (a.updated ?? 0) ||
          String(a.name).localeCompare(String(b.name)),
      );
  });
  app.get("/api/groups/available", async (req) => {
    const groups = await refresh(req.user);
    return groups.map((g) => ({
      avatar: "/api/groups/avatar?group=" + encodeURIComponent(g.id),
      id: g.id,
      name: g.name,
      allowed: !!store.db
        .prepare("SELECT 1 FROM selected_groups WHERE user_id=? AND group_id=?")
        .get(req.user.id, g.id),
    }));
  });
  app.put("/api/groups", async (req) => {
    const { ids } = z
      .object({ ids: z.array(groupId).max(200) })
      .parse(req.body);
    const groups = await refresh(req.user);
    if (ids.some((id) => !groups.some((g) => g.id === id)))
      return fail(403, "You must be a member of each selected Signal group");
    // Older clients may still edit subscriptions. They cannot remove a channel
    // which another server in this account is using.
    for (const row of store.db.prepare("SELECT group_id FROM server_channels WHERE user_id=?").all(req.user.id))
      if (!ids.includes(String(row.group_id)) && groups.some(g => g.id === row.group_id)) ids.push(String(row.group_id));
    store.db.exec("BEGIN");
    try {
      store.db
        .prepare("DELETE FROM selected_groups WHERE user_id=?")
        .run(req.user.id);
      for (const g of groups.filter((g) => ids.includes(g.id)))
        store.db
          .prepare("INSERT INTO selected_groups VALUES(?,?,?)")
          .run(req.user.id, g.id, g.name);
      store.db.exec("COMMIT");
    } catch (e) {
      store.db.exec("ROLLBACK");
      throw e;
    }
    await refresh(req.user);
    return { ok: true };
  });
  const contactRefresh = new Map<string, number>();
  app.post("/api/history", { bodyLimit: 2500000 }, async (req) => {
    const input = historyBatch.parse(req.body);
    await refresh(req.user);
    const result = importHistory(store, req.user, input);
    contactRefresh.delete(req.user.id);
    return result;
  });
  async function refreshNames(user: User) {
    if (Date.now() - (contactRefresh.get(user.id) ?? 0) < 60000) return;
    contactRefresh.set(user.id, Date.now());
    const recipients = store.db
      .prepare(
        "SELECT DISTINCT m.sender FROM (SELECT user_id,sender FROM messages WHERE outgoing=0 UNION SELECT user_id,recipient AS sender FROM group_members) m LEFT JOIN sender_names n ON n.user_id=m.user_id AND n.sender=m.sender WHERE m.user_id=? AND n.name IS NULL LIMIT 50",
      )
      .all(user.id)
      .map((m) => String(m.sender));
    if (!recipients.length) return;
    const contacts = await signal.call(user.id, "listContacts", {
      account: user.account,
      allRecipients: true,
    }, 8000);
    if (!Array.isArray(contacts) || closing) return;
    for (const c of contacts) {
      const name = [
        c?.name,
        [c?.profile?.givenName, c?.profile?.familyName]
          .filter((v) => typeof v === "string")
          .join(" "),
      ].find((v) => typeof v === "string" && v.trim());
      if (!name) continue;
      for (const sender of [c.uuid, c.number]) {
        if (
          typeof sender !== "string" ||
          (!store.peer(user.id, sender) &&
            !store.db
              .prepare(
                "SELECT 1 FROM messages WHERE user_id=? AND sender=? LIMIT 1",
              )
              .get(user.id, sender))
        )
          continue;
        store.db
          .prepare(
            "INSERT INTO sender_names VALUES(?,?,?) ON CONFLICT(user_id,sender) DO UPDATE SET name=excluded.name",
          )
          .run(user.id, sender, name.trim().slice(0, 200));
      }
    }
    contactRefresh.set(user.id, Date.now());
  }
  function messageContent(m: any) {
    const row = store.db
      .prepare("SELECT json FROM message_meta WHERE message_id=?")
      .get(m.id);
    const meta = row
      ? JSON.parse(String(row.json))
      : { mentions: [], textStyles: [], previews: [] };
    return {
      mentions: meta.mentions.map((r: any) => ({
        ...r,
        name: personName(
          String(
            store.db
              .prepare("SELECT user_id FROM messages WHERE id=?")
              .get(m.id)?.user_id,
          ),
          r.recipient,
        ),
      })),
      textStyles: meta.textStyles,
      previews: meta.previews.map((p: any) => ({
        ...p,
        image: p.imageId ? "/api/photos/" + p.imageId : undefined,
      })),
      files: store.db
        .prepare(
          "SELECT id,name,mime,COALESCE((SELECT bytes FROM file_lengths WHERE id=files.id),length(data)) AS size,photo_id AS photoId FROM files WHERE message_id=?",
        )
        .all(m.id)
        .map((f) => ({ ...f, url: "/api/files/" + f.id })),
    };
  }
  function presentMessage(user: string, m: any) {
    return {
      id: m.id,
      sender: m.sender,
      body: m.body,
      timestamp: m.timestamp,
      outgoing: m.outgoing,
      expires: m.expires,
      groupId:
        m.group_id ??
        store.db.prepare("SELECT group_id FROM messages WHERE id=?").get(m.id)
          ?.group_id,
      reactions: reactionSummary(store, String(m.id), user),
      quote: quoteSummary(store, String(m.id), user),
      saved: !!store.db
        .prepare(
          "SELECT 1 FROM saved_messages WHERE user_id=? AND message_id=?",
        )
        .get(user, m.id),
      ...messageContent(m),
      senderName: m.outgoing
        ? "You"
        : (store.db
            .prepare(
              "SELECT name FROM sender_names WHERE user_id=? AND sender=?",
            )
            .get(user, m.sender)?.name ??
          (/^\+\d+$/.test(String(m.sender)) ? m.sender : "Signal member")),
      senderAvatar:
        "/api/messages/" +
        store.db
          .prepare(
            "SELECT MIN(id) AS id FROM messages WHERE user_id=? AND sender=?",
          )
          .get(user, m.sender)?.id +
        "/avatar",
      photos: store.db
        .prepare("SELECT p.id,p.width,p.height,f.id AS originalId,f.mime AS originalMime,t.photo_id AS thumbnailId FROM photos p LEFT JOIN files f ON f.photo_id=p.id LEFT JOIN photo_thumbnails t ON t.photo_id=p.id WHERE p.message_id=?")
        .all(m.id as string)
        .filter(
          (p) =>
            !messageContent(m).previews.some(
              (preview: any) => preview.imageId === p.id,
            ),
        )
        .map((p) => ({ ...p, url: "/api/photos/" + p.id, originalUrl:p.originalId?"/api/files/"+p.originalId:undefined,thumbnailUrl:p.thumbnailId?"/api/photos/"+p.id+"/thumbnail":undefined })),
    };
  }
  app.get("/api/messages/sync",async (req,reply)=>{
    const {group,cursor,wait}=z.object({group:groupId,cursor:z.coerce.number().int().nonnegative().optional(),wait:z.coerce.number().int().min(0).max(15000).default(0)}).parse(req.query);
    await refresh(req.user);if(!store.permitted(req.user.id,group))return fail(403,"This conversation is unavailable");
    store.prune();
    if(wait && cursor!==undefined && cursor===chatCursor(req.user.id,group)){
      const canceled=new AbortController();
      const cancel=()=>canceled.abort();
      reply.raw.on("close",cancel);
      try {await waitForChange(()=>closing||!store.permitted(req.user.id,group)||chatCursor(req.user.id,group)!==cursor,canceled.signal,wait);}
      finally {reply.raw.off("close",cancel);}
      if(closing||canceled.signal.aborted)return reply.code(204).send();
      if(!store.session(req.headers.authorization?.slice(7)??req.cookies.session??""))return fail(401,"Connect Signal to continue");
      await refresh(req.user);
      if(!store.permitted(req.user.id,group))return fail(403,"This conversation is unavailable");
      store.prune();
    }
    void refreshNames(req.user).catch(()=>{});
    const floor=Number(store.db.prepare("SELECT revision FROM message_change_floors WHERE user_id=? AND group_id=?").get(req.user.id,group)?.revision??0);
    const latest=Math.max(floor,Number(store.db.prepare("SELECT COALESCE(MAX(revision),0) n FROM message_changes WHERE user_id=? AND group_id=?").get(req.user.id,group)!.n));
    const reset=cursor===undefined||cursor>latest||cursor<floor;
    if(reset){const rows=store.db.prepare("SELECT * FROM (SELECT * FROM messages WHERE user_id=? AND group_id=? ORDER BY timestamp DESC,id DESC LIMIT 200) ORDER BY timestamp,id").all(req.user.id,group);return {reset:true,cursor:latest,hasMore:false,hasOlder:rows.length===200,messages:rows.map(m=>presentMessage(req.user.id,m)),removed:[]};}
    const changes=store.db.prepare("SELECT revision,message_id FROM message_changes WHERE user_id=? AND group_id=? AND revision>? ORDER BY revision LIMIT 501").all(req.user.id,group,cursor);
    const page=changes.slice(0,500),ids=[...new Set(page.map(r=>String(r.message_id)))],messages:any[]=[],removed:string[]=[];
    for(const id of ids){const m=store.db.prepare("SELECT * FROM messages WHERE id=? AND user_id=? AND group_id=?").get(id,req.user.id,group);if(m)messages.push(presentMessage(req.user.id,m));else removed.push(id);}
    return {reset:false,cursor:page.length?Number(page.at(-1)!.revision):latest,hasMore:changes.length>500,messages,removed};
  });
  app.get("/api/messages", async (req) => {
    const { group, before, beforeId, since } = z
      .object({
        group: groupId,
        before: z.coerce.number().int().positive().optional(),
        beforeId: z.string().max(64).default(""),
        since: z.coerce.number().int().positive().optional(),
      })
      .parse(req.query);
    await refresh(req.user);
    if (!store.permitted(req.user.id, group))
      return fail(403, "This group is not available");
    store.prune();
    void refreshNames(req.user).catch(() => {});
    return store.db
      .prepare(
        "SELECT id,sender,body,timestamp,outgoing,expires FROM (SELECT * FROM messages WHERE user_id=? AND group_id=? AND (? IS NULL OR timestamp < ? OR (timestamp = ? AND id < ?)) AND (? IS NULL OR timestamp >= ?) ORDER BY timestamp DESC,id DESC LIMIT ?) ORDER BY timestamp,id",
      )
      .all(
        req.user.id,
        group,
        before ?? null,
        before ?? null,
        before ?? null,
        beforeId,
        since ?? null,
        since ?? null,
        since ? -1 : 200,
      )
      .map((m) => presentMessage(req.user.id, m));
  });
  previewRoutes(app, store);
  const avatarRefresh = new Map<string, number>();
  const profileReads = new Map<
    string,
    Promise<Awaited<ReturnType<typeof normalizePhoto>>>
  >();
  async function profilePhoto(user: User, sender: string) {
    const personId = store.peer(user.id, sender)?.recipient ?? sender;
    const shared = store.db
      .prepare("SELECT image,width,height FROM shared_people WHERE person_id=?")
      .get(personId.toLowerCase());
    if (shared)
      return {
        data: Buffer.from(shared.image as Uint8Array),
        width: Number(shared.width),
        height: Number(shared.height),
      };
    const key = `${user.id}:${sender}`;
    const pending = profileReads.get(key);
    if (pending) return pending;
    const task = (async () => {
      const get = () =>
        signal.call(user.id, "getAvatar", {
          account: user.account,
          profile: sender,
        });
      let result;
      try {
        result = await get();
      } catch (error) {
        // Existing links may have cached profile metadata while avatar downloads
        // were disabled. Explicit listContacts recipients force a profile refresh.
        if (Date.now() - (avatarRefresh.get(key) ?? 0) < 300000) throw error;
        avatarRefresh.set(key, Date.now());
        await signal.call(user.id, "listContacts", {
          account: user.account,
          allRecipients: true,
          recipient: [sender],
        });
        result = await get();
      }
      if (
        typeof result?.data !== "string" ||
        result.data.length > MAX_PHOTO_BYTES * 1.4
      )
        throw new Error("Picture unavailable");
      return normalizePhoto(Buffer.from(result.data, "base64"));
    })();
    profileReads.set(key, task);
    try {
      return await task;
    } finally {
      profileReads.delete(key);
    }
  }
  app.get("/api/messages/:id/avatar", async (req, reply) => {
    const { id } = z
      .object({ id: z.string().regex(/^[a-f0-9]{64}$/) })
      .parse(req.params);
    await refresh(req.user);
    store.prune();
    const message = store.db
      .prepare("SELECT sender,group_id FROM messages WHERE id=? AND user_id=?")
      .get(id, req.user.id);
    if (!message || !store.permitted(req.user.id, String(message.group_id)))
      return fail(404, "Picture unavailable");
    try {
      const photo = await profilePhoto(req.user, String(message.sender));
      store.prune();
      if (
        !store.session(
          req.headers.authorization?.slice(7) ?? req.cookies.session ?? "",
        ) ||
        !store.permitted(req.user.id, String(message.group_id)) ||
        !store.db
          .prepare("SELECT 1 FROM messages WHERE id=? AND user_id=?")
          .get(id, req.user.id)
      )
        return fail(404, "Picture unavailable");
      return reply
        .header("Cross-Origin-Resource-Policy", "same-origin")
        .type("image/webp")
        .send(photo.data);
    } catch {
      return reply.code(404).send({ error: "Picture unavailable" });
    }
  });
  app.get("/api/groups/avatar", async (req, reply) => {
    const { group } = z.object({ group: groupId }).parse(req.query);
    const groups = await refresh(req.user);
    if (!groups.some((g) => g.id === group))
      return fail(403, "This group is not available");
    try {
      const key = `${req.user.id}:${group}`;
      if (Date.now() - (avatarRefresh.get(key) ?? 0) > 300000) {
        // In signal-cli 0.14.10 the filtered listGroups command refreshes the
        // group from Signal, including an avatar skipped during initial sync.
        // The unfiltered command only reads the existing local group cache.
        const current = parseGroups(
          await signal.call(req.user.id, "listGroups", {
            account: req.user.account,
            groupId: [group],
          }),
        );
        if (
          !current.some(
            (g) =>
              g.id === group && g.isMember && !g.isBlocked && !g.isTerminated,
          )
        )
          return reply.code(403).send({ error: "This group is not available" });
        avatarRefresh.set(key, Date.now());
      }
      const result = await signal.call(req.user.id, "getAvatar", {
        account: req.user.account,
        groupId: group,
      });
      if (
        typeof result?.data !== "string" ||
        result.data.length > MAX_PHOTO_BYTES * 1.4
      )
        return reply.code(404).send({ error: "No group picture" });
      const photo = await normalizePhoto(Buffer.from(result.data, "base64"));
      if (
        !store.session(
          req.headers.authorization?.slice(7) ?? req.cookies.session ?? "",
        )
      )
        return reply.code(401).send({ error: "Session ended" });
      reply.header("Cross-Origin-Resource-Policy", "same-origin");
      return reply.type("image/webp").send(photo.data);
    } catch {
      return reply.code(404).send({ error: "No group picture" });
    }
  });
  app.get("/api/photos/:id", async (req, reply) => {
    const { id } = z
      .object({ id: z.string().regex(/^[a-f0-9]{64}$/) })
      .parse(req.params);
    const owner = store.db
      .prepare(
        "SELECT m.group_id FROM photos p JOIN messages m ON m.id=p.message_id WHERE p.id=? AND m.user_id=?",
      )
      .get(id, req.user.id);
    if (!owner) return fail(404, "Photo unavailable");
    await refresh(req.user);
    store.prune();
    if (!store.permitted(req.user.id, String(owner.group_id)))
      return fail(404, "Photo unavailable");
    const photo = store.db
      .prepare(
        "SELECT p.data FROM photos p JOIN messages m ON m.id=p.message_id WHERE p.id=? AND m.user_id=?",
      )
      .get(id, req.user.id);
    if (!photo) return fail(404, "Photo unavailable");
    reply.header("Cross-Origin-Resource-Policy", "same-origin");
    if (encryptedBytes(photo.data as Uint8Array)) return { encrypted: Buffer.from(photo.data as Uint8Array).toString(), context: `photo:${(req.params as any).id}`, mime: "image/webp" };
    return reply.type("image/webp").send(Buffer.from(photo.data as Uint8Array));
  });
  app.get("/api/photos/:id/thumbnail", async (req, reply) => {
    const { id } = z
      .object({ id: z.string().regex(/^[a-f0-9]{64}$/) })
      .parse(req.params);
    const owner = store.db
      .prepare(
        "SELECT m.group_id FROM photos p JOIN messages m ON m.id=p.message_id WHERE p.id=? AND m.user_id=?",
      )
      .get(id, req.user.id);
    if (!owner) return fail(404, "Photo unavailable");
    await refresh(req.user);
    store.prune();
    if (!store.permitted(req.user.id, String(owner.group_id)))
      return fail(404, "Photo unavailable");
    const photo = store.db
      .prepare(
        "SELECT t.data FROM photos p JOIN photo_thumbnails t ON t.photo_id=p.id JOIN messages m ON m.id=p.message_id WHERE p.id=? AND m.user_id=?",
      )
      .get(id, req.user.id);
    if (!photo) return fail(404, "Photo unavailable");
    reply.header("Cross-Origin-Resource-Policy", "same-origin");
    if (encryptedBytes(photo.data as Uint8Array)) return { encrypted: Buffer.from(photo.data as Uint8Array).toString(), context: `photo:${(req.params as any).id}:thumbnail`, mime: "image/webp" };
    return reply.type("image/webp").send(Buffer.from(photo.data as Uint8Array));
  });
  app.get("/api/messages/status",async req=>{
    const {requestId,group}=z.object({requestId:z.uuid(),group:groupId}).parse(req.query);
    await refresh(req.user);store.prune();
    if(!store.permitted(req.user.id,group))return fail(403,"Conversation unavailable");
    const send=store.db.prepare("SELECT state,timestamp FROM sends WHERE user_id=? AND request_id=?").get(req.user.id,requestId);
    if(!send)return {state:"missing"};
    const receipt=store.db.prepare("SELECT message_id,group_id FROM send_receipts WHERE user_id=? AND request_id=?").get(req.user.id,requestId);
    if(send.state!=="sent"||!receipt||receipt.group_id!==group)return {state:"unconfirmed"};
    const message=store.db.prepare("SELECT * FROM messages WHERE id=? AND user_id=? AND group_id=?").get(receipt.message_id,req.user.id,group);
    return {state:"sent",timestamp:send.timestamp,message:message?presentMessage(req.user.id,message):null};
  });
  app.post("/api/messages", async (req) => {
    const input = z
      .object({
        group: groupId,
        body: z.string().max(10000).default(""),
        requestId: z.uuid(),
        uploads: z.array(z.uuid()).max(10).default([]),
        replyTo: z
          .string()
          .regex(/^[a-f0-9]{64}$/)
          .optional(),
        mentions: z
          .array(
            z.object({
              start: z.number().int().nonnegative(),
              length: z.number().int().positive(),
              recipient: z.string().min(1).max(100),
            }),
          )
          .max(100)
          .default([]),
        preview: z
          .object({
            url: z.string().max(4096),
            title: z.string().max(500),
            description: z.string().max(2000).optional(),
          })
          .optional(),
      })
      .parse(req.body);
    if (!input.body.trim() && !input.uploads.length)
      return fail(400, "Write a message or attach a file");
    const groups = await refresh(req.user);
    store.prune();
    if (!store.permitted(req.user.id, input.group))
      return fail(403, "Conversation unavailable");
    const hash = store.vault.fingerprint(
      JSON.stringify([
        input.group,
        input.body,
        input.uploads,
        input.mentions,
        input.preview,
        input.replyTo,
      ]),
    );
    const existing = store.db
      .prepare("SELECT * FROM sends WHERE user_id=? AND request_id=?")
      .get(req.user.id, input.requestId);
    if (existing) {
      if (existing.body_hash !== hash)
        return fail(409, "Request ID already used");
      if (existing.state !== "sent")
        return fail(
          409,
          "Delivery unconfirmed. Check Signal before sending again.",
        );
      const prior=store.db.prepare("SELECT * FROM messages WHERE user_id=? AND group_id=? AND outgoing=1 AND timestamp=?").get(req.user.id,input.group,existing.timestamp);
      return { timestamp: existing.timestamp, message:prior?presentMessage(req.user.id,prior):null };
    }
    const quote = input.replyTo
      ? store.db
          .prepare(
            "SELECT * FROM messages WHERE id=? AND user_id=? AND group_id=? AND (expires IS NULL OR expires>?)",
          )
          .get(input.replyTo, req.user.id, input.group, Date.now())
      : undefined;
    if (input.replyTo && !quote)
      return fail(404, "Original message unavailable");
    const direct = input.group.startsWith("dm:"),
      recipient = direct ? input.group.slice(3) : undefined;
    for (const mention of input.mentions)
      if (
        direct ||
        mention.start + mention.length > input.body.length ||
        !store.db
          .prepare(
            "SELECT 1 FROM group_members WHERE user_id=? AND group_id=? AND recipient=?",
          )
          .get(req.user.id, input.group, mention.recipient)
      )
        return fail(400, "Mentions must name a member of this channel");
    if (
      input.preview &&
      (!safeUrl(input.preview.url) || !input.body.includes(input.preview.url))
    )
      return fail(400, "The preview link must appear in the message");
    const uploads = input.uploads.map((id) =>
      store.db
        .prepare(
          "SELECT * FROM uploads WHERE id=? AND user_id=? AND group_id=? AND request_id IS NULL",
        )
        .get(id, req.user.id, input.group),
    );
    if (
      new Set(input.uploads).size !== input.uploads.length ||
      uploads.some((f) => !f)
    )
      return fail(
        400,
        "An attachment expired or belongs to another conversation",
      );
    if (
      uploads.reduce((n, f) => n + store.vault.readUpload(f!.data as Uint8Array).length, 0) >
      MAX_FILE_BYTES
    )
      return fail(413, "Attachments must total 25 MB or less");
    let expires =
      groups.find((g) => g.id === input.group)?.messageExpirationTime ?? 0;
    if (direct) {
      const contacts = await signal.call(req.user.id, "listContacts", {
        account: req.user.account,
        allRecipients: true,
        recipient: [recipient],
      });
      const contact = Array.isArray(contacts)
        ? contacts.find((c) => c.uuid === recipient || c.number === recipient)
        : undefined;
      if (!contact || contact.isBlocked)
        return fail(403, "This Signal contact is unavailable");
      expires = Number(contact.messageExpirationTime) || 0;
    }
    if (
      !store.session(
        req.headers.authorization?.slice(7) ?? req.cookies.session ?? "",
      ) ||
      !store.permitted(req.user.id, input.group)
    )
      return fail(403, "Conversation unavailable");
    if (
      input.uploads.some(
        (id) =>
          !store.db
            .prepare(
              "SELECT 1 FROM uploads WHERE id=? AND user_id=? AND group_id=? AND request_id IS NULL AND expires>?",
            )
            .get(id, req.user.id, input.group, Date.now()),
      )
    )
      return fail(400, "An attachment is no longer available");
    if (
      quote &&
      !store.db
        .prepare(
          "SELECT 1 FROM messages WHERE id=? AND body=? AND (expires IS NULL OR expires>?)",
        )
        .get(quote.id, quote.body, Date.now())
    )
      return fail(404, "Original message changed or expired");
    store.db
      .prepare("INSERT INTO sends VALUES(?,?,?,'pending',NULL)")
      .run(req.user.id, input.requestId, hash);
    for (const f of uploads)
      store.db
        .prepare("UPDATE uploads SET request_id=? WHERE id=?")
        .run(input.requestId, f!.id);
    const result = await signal.call(
      req.user.id,
      "send",
      {
        account: req.user.account,
        ...(direct ? { recipient: [recipient] } : { groupId: input.group }),
        message: input.body,
        ...(quote
          ? {
              quoteTimestamp: quote.timestamp,
              quoteAuthor: quote.sender,
              quoteMessage: store.vault.key(req.user.id) ? "" : quote.body,
            }
          : {}),
        attachments: uploads.map(
          (f) =>
            "data:" +
            f!.mime +
            ";filename=" +
            encodeURIComponent(store.vault.readName(String(f!.name))) +
            ";base64," +
            store.vault.readUpload(f!.data as Uint8Array).toString("base64"),
        ),
        mentions: input.mentions.map(
          (m) => m.start + ":" + m.length + ":" + m.recipient,
        ),
        ...(input.preview
          ? {
              previewUrl: input.preview.url,
              previewTitle: input.preview.title,
              previewDescription: input.preview.description,
            }
          : {}),
      },
      120000,
    );
    if (
      !Number.isSafeInteger(result.timestamp) ||
      result.results?.some((r: any) => r.type && r.type !== "SUCCESS")
    )
      return fail(
        409,
        "Signal delivery unconfirmed. Check Signal before sending again.",
      );
    store.db
      .prepare(
        "UPDATE sends SET state='sent',timestamp=? WHERE user_id=? AND request_id=?",
      )
      .run(result.timestamp, req.user.id, input.requestId);
    const id = ingest(store, req.user.id, {
      account: req.user.account,
      envelope: {
        syncMessage: {
          sentMessage: {
            timestamp: result.timestamp,
            message: input.body,
            ...(quote
              ? { quote: { id: quote.timestamp, author: quote.sender } }
              : {}),
            ...(direct
              ? { destinationUuid: recipient }
              : { groupInfo: { groupId: input.group } }),
            mentions: input.mentions,
            previews: input.preview ? [input.preview] : [],
            attachments: uploads.map((f) => ({
              id: f!.id,
              contentType: f!.mime,
            })),
            expiresInSeconds: expires,
          },
        },
      },
    });
    store.db.prepare("INSERT OR REPLACE INTO send_receipts VALUES(?,?,?,?)").run(req.user.id,input.requestId,input.group,id??null);
    if (id)
      for (const f of uploads)
        await saveFile(
          store,
          req.user.id,
          id,
          store.vault.readUpload(f!.data as Uint8Array),
          store.vault.readName(String(f!.name)),
          String(f!.id),
        );
    for (const f of uploads)
      store.db.prepare("DELETE FROM uploads WHERE id=?").run(f!.id);
    const sent=id?store.db.prepare("SELECT * FROM messages WHERE id=? AND user_id=?").get(id,req.user.id):undefined;
    return { timestamp: result.timestamp, message:sent?presentMessage(req.user.id,sent):null };
  });
  if (existsSync(resolve("dist")))
    await app.register(staticFiles, { root: resolve("dist") });
  void sweepSpool(options.dir).catch(() => {});
  const sweep = setInterval(
    () => void sweepSpool(options.dir).catch(() => {}),
    60000,
  );
  sweep.unref();
  const interval = setInterval(() => store.prune(), 1000);
  interval.unref();
  const maintain = setInterval(() => {
    for (const row of store.db
      .prepare("SELECT * FROM users WHERE account IS NOT NULL")
      .all() as User[])
      if (
        (store.vault.key(row.id) || store.vault.allowLegacy) && store.db
          .prepare("SELECT 1 FROM sessions WHERE user_id=? AND expires>?")
          .get(row.id, Date.now())
      )
        void refresh(row).catch(() => {});
      else signal.stop?.(row.id);
  }, 30000);
  maintain.unref();
  app.addHook("onClose", async () => {
    closing = true;
    clearInterval(sweep);
    clearInterval(interval);
    clearInterval(maintain);
    clearInterval(readTimer);
    clearInterval(pushTimer);
    signal.close();
    await readSync.close();
    await Promise.allSettled(mediaTasks.values());
    await pushDelivery.close();
    store.db.close();
  });
  return { app, store, signal };
}
