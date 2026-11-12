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
}) {
  const store = new Store(options.dir);
  let closing = false;
  const signal =
    options.signal ??
    new Signal(options.dir, (user, event) => ingest(store, user, event));
  const app = Fastify({ logger: false, bodyLimit: 32000, trustProxy: false });
  const origin =
    options.origin ?? process.env.PUBLIC_ORIGIN ?? "http://localhost:4310";
  await app.register(cookie);
  await app.register(rateLimit, { max: 180, timeWindow: "1 minute" });
  app.decorateRequest("user");
  app.addHook("onRequest", async (req, reply) => {
    reply
      .header("Cache-Control", "no-store")
      .header("X-Content-Type-Options", "nosniff")
      .header("Referrer-Policy", "no-referrer");
    reply.header(
      "Content-Security-Policy",
      "default-src 'self'; img-src 'self' data:; style-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
    );
    if (req.headers.origin && req.headers.origin !== origin)
      return reply.code(403).send({ error: "Origin not allowed" });
    const route = req.routeOptions.url ?? "";
    if (
      !route.startsWith("/api/") ||
      route === "/api/health" ||
      route === "/api/session"
    )
      return;
    const bearer = req.headers.authorization?.startsWith("Bearer ")
      ? req.headers.authorization.slice(7)
      : undefined;
    const user = store.session(bearer ?? req.cookies.session ?? "");
    if (!user)
      return reply.code(401).send({ error: "Connect Signal to continue" });
    req.user = user;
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
  async function refresh(user: User) {
    if (!user.account) return [];
    const groups = z
      .array(
        z.object({
          id: groupId,
          name: z.string(),
          isMember: z.boolean(),
          isBlocked: z.boolean().optional(),
          expirationTime: z.number().optional(),
        }),
      )
      .parse(
        await signal.call(user.id, "listGroups", { account: user.account }),
      );
    if (closing) return [];
    const joined = groups.filter((g) => g.isMember && !g.isBlocked);
    store.db.exec("BEGIN");
    try {
      store.db.prepare("DELETE FROM memberships WHERE user_id=?").run(user.id);
      for (const g of joined)
        if (
          store.db
            .prepare(
              "SELECT 1 FROM selected_groups WHERE user_id=? AND group_id=?",
            )
            .get(user.id, g.id)
        )
          store.db
            .prepare("INSERT INTO memberships VALUES(?,?,?)")
            .run(user.id, g.id, g.name);
      store.db
        .prepare(
          "DELETE FROM messages WHERE user_id=? AND group_id NOT IN (SELECT group_id FROM memberships WHERE user_id=?)",
        )
        .run(user.id, user.id);
      store.db.exec("COMMIT");
    } catch (e) {
      store.db.exec("ROLLBACK");
      throw e;
    }
    return joined;
  }
  app.get("/api/health", async () => ({ ok: true, version: "0.2.0" }));
  app.post(
    "/api/session",
    { config: { rateLimit: { max: 5, timeWindow: "1 hour" } } },
    async (req, reply) => {
      const input = z
        .object({ consent: z.literal(true), native: z.boolean().optional() })
        .parse(req.body);
      const current = store.session(req.cookies.session ?? "");
      if (current && !input.native) return { ok: true };
      const id = store.addDevice();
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
    signal.stop?.(req.user.id);
    reply.clearCookie("session", { path: "/" });
    return { ok: true };
  });
  const links = new Map<
    string,
    { status: string; qr?: string; error?: string }
  >();
  app.get("/api/me", async (req) => ({
    name: "Signal",
    linked: !!req.user.account,
    link: links.get(req.user.id) ?? null,
  }));
  app.post(
    "/api/link",
    { config: { rateLimit: { max: 3, timeWindow: "5 minutes" } } },
    async (req) => {
      z.object({ consent: z.literal(true) }).parse(req.body);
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
            { deviceLinkUri, deviceName: "Cosign Bridge" },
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
  app.get("/api/groups", async (req) => {
    await refresh(req.user);
    store.prune();
    return store.db
      .prepare(
        "SELECT m.group_id AS id,m.name,(SELECT body FROM messages WHERE user_id=m.user_id AND group_id=m.group_id AND (expires IS NULL OR expires>strftime('%s','now')*1000) ORDER BY timestamp DESC LIMIT 1) AS preview,(SELECT MAX(timestamp) FROM messages WHERE user_id=m.user_id AND group_id=m.group_id) AS updated FROM memberships m WHERE m.user_id=? ORDER BY updated DESC,m.name",
      )
      .all(req.user.id);
  });
  app.get("/api/groups/available", async (req) => {
    const groups = await refresh(req.user);
    return groups.map((g) => ({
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
    store.db.exec("BEGIN");
    try {
      store.db
        .prepare("DELETE FROM selected_groups WHERE user_id=?")
        .run(req.user.id);
      for (const g of groups.filter((g) => ids.includes(g.id)))
        store.db
          .prepare("INSERT INTO selected_groups VALUES(?,?,?)")
          .run(req.user.id, g.id, g.name);
      store.db
        .prepare(
          "DELETE FROM messages WHERE user_id=? AND group_id NOT IN (SELECT group_id FROM selected_groups WHERE user_id=?)",
        )
        .run(req.user.id, req.user.id);
      store.db
        .prepare(
          "DELETE FROM memberships WHERE user_id=? AND group_id NOT IN (SELECT group_id FROM selected_groups WHERE user_id=?)",
        )
        .run(req.user.id, req.user.id);
      store.db.exec("COMMIT");
    } catch (e) {
      store.db.exec("ROLLBACK");
      throw e;
    }
    await refresh(req.user);
    return { ok: true };
  });
  app.get("/api/messages", async (req) => {
    const { group } = z.object({ group: groupId }).parse(req.query);
    await refresh(req.user);
    if (!store.permitted(req.user.id, group))
      return fail(403, "This group is not available");
    store.prune();
    return store.db
      .prepare(
        "SELECT id,sender,body,timestamp,outgoing,expires FROM (SELECT * FROM messages WHERE user_id=? AND group_id=? ORDER BY timestamp DESC LIMIT 200) ORDER BY timestamp",
      )
      .all(req.user.id, group);
  });
  app.post("/api/messages", async (req) => {
    const input = z
      .object({
        group: groupId,
        body: z.string().trim().min(1).max(10000),
        requestId: z.uuid(),
      })
      .parse(req.body);
    const groups = await refresh(req.user);
    if (!store.permitted(req.user.id, input.group))
      return fail(403, "This group is not available");
    const hash = digest(JSON.stringify([input.group, input.body]));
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
      return { timestamp: existing.timestamp };
    }
    store.db
      .prepare("INSERT INTO sends VALUES(?,?,?,'pending',NULL)")
      .run(req.user.id, input.requestId, hash);
    const result = await signal.call(req.user.id, "send", {
      account: req.user.account,
      groupId: input.group,
      message: input.body,
    });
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
    ingest(store, req.user.id, {
      account: req.user.account,
      envelope: {
        syncMessage: {
          sentMessage: {
            timestamp: result.timestamp,
            message: input.body,
            groupInfo: { groupId: input.group },
            expiresInSeconds:
              groups.find((g) => g.id === input.group)?.expirationTime ?? 0,
          },
        },
      },
    });
    return { timestamp: result.timestamp };
  });
  if (existsSync(resolve("dist")))
    await app.register(staticFiles, { root: resolve("dist") });
  const interval = setInterval(() => store.prune(), 1000);
  interval.unref();
  const maintain = setInterval(() => {
    for (const row of store.db
      .prepare("SELECT * FROM users WHERE account IS NOT NULL")
      .all() as User[])
      if (
        store.db
          .prepare("SELECT 1 FROM sessions WHERE user_id=? AND expires>?")
          .get(row.id, Date.now())
      )
        void refresh(row).catch(() => {});
      else signal.stop?.(row.id);
  }, 30000);
  maintain.unref();
  app.addHook("onClose", async () => {
    closing = true;
    clearInterval(interval);
    clearInterval(maintain);
    signal.close();
    store.db.close();
  });
  return { app, store, signal };
}
