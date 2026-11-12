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
      route === "/api/login"
    )
      return;
    const bearer = req.headers.authorization?.startsWith("Bearer ")
      ? req.headers.authorization.slice(7)
      : undefined;
    const user = store.session(bearer ?? req.cookies.session ?? "");
    if (!user) return reply.code(401).send({ error: "Sign in to continue" });
    req.user = user;
  });
  app.setErrorHandler((error, _req, reply) => {
    if (error instanceof z.ZodError)
      return reply.code(400).send({ error: "Invalid input" });
    const e = error as Error & { statusCode?: number };
    return reply
      .code(e.statusCode ?? 503)
      .send({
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
    const joined = groups.filter((g) => g.isMember && !g.isBlocked);
    store.db.exec("BEGIN");
    try {
      store.db.prepare("DELETE FROM memberships WHERE user_id=?").run(user.id);
      for (const g of joined)
        if (
          store.db.prepare("SELECT 1 FROM allowed_groups WHERE id=?").get(g.id)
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
  app.get("/api/health", async () => ({ ok: true, version: "0.1.0" }));
  app.post(
    "/api/login",
    { config: { rateLimit: { max: 8, timeWindow: "1 minute" } } },
    async (req, reply) => {
      const input = z
        .object({
          name: z.string().min(1).max(80),
          password: z.string().max(256),
          native: z.boolean().optional(),
        })
        .parse(req.body);
      const user = store.authenticate(input.name, input.password);
      if (!user) return fail(401, "Incorrect username or password");
      const token = store.issueSession(user.id);
      if (!input.native)
        reply.setCookie("session", token, {
          httpOnly: true,
          secure: origin.startsWith("https:"),
          sameSite: "strict",
          path: "/",
          maxAge: 7 * 86400,
        });
      return { name: user.name, ...(input.native ? { token } : {}) };
    },
  );
  app.post("/api/logout", async (req, reply) => {
    const token =
      req.headers.authorization?.slice(7) ?? req.cookies.session ?? "";
    store.db.prepare("DELETE FROM sessions WHERE hash=?").run(digest(token));
    reply.clearCookie("session", { path: "/" });
    return { ok: true };
  });
  const links = new Map<
    string,
    { status: string; qr?: string; error?: string }
  >();
  app.get("/api/me", async (req) => ({
    name: req.user.name,
    admin: !!req.user.admin,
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
            const account = result.number ?? result.aci;
            if (typeof account !== "string")
              throw new Error("Invalid provisioning result");
            store.db
              .prepare("UPDATE users SET account=? WHERE id=?")
              .run(account, req.user.id);
            links.set(req.user.id, { status: "linked" });
            await signal.call(req.user.id, "sendSyncRequest", { account });
          })
          .catch(() =>
            links.set(req.user.id, {
              status: store.user(req.user.id)?.account ? "linked" : "error",
              error:
                "Link expired or sync failed. Refresh and check your Signal linked devices.",
            }),
          );
        return { status: "waiting", qr };
      } catch (e) {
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
        "SELECT group_id AS id,name FROM memberships WHERE user_id=? ORDER BY name",
      )
      .all(req.user.id);
  });
  app.get("/api/admin/groups", async (req) => {
    if (!req.user.admin) return fail(403, "Administrator required");
    const groups = await refresh(req.user);
    return groups.map((g) => ({
      id: g.id,
      name: g.name,
      allowed: !!store.db
        .prepare("SELECT 1 FROM allowed_groups WHERE id=?")
        .get(g.id),
    }));
  });
  app.put("/api/admin/groups", async (req) => {
    if (!req.user.admin) return fail(403, "Administrator required");
    const input = z
      .object({ id: groupId, enabled: z.boolean() })
      .parse(req.body);
    const groups = await refresh(req.user);
    const group = groups.find((g) => g.id === input.id);
    if (!group) return fail(403, "Group membership required");
    if (input.enabled)
      store.db
        .prepare("INSERT OR REPLACE INTO allowed_groups VALUES(?,?)")
        .run(group.id, group.name);
    else {
      store.db.prepare("DELETE FROM allowed_groups WHERE id=?").run(group.id);
      store.db.prepare("DELETE FROM messages WHERE group_id=?").run(group.id);
      store.db
        .prepare("DELETE FROM memberships WHERE group_id=?")
        .run(group.id);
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
      void refresh(row).catch(() => {});
  }, 30000);
  maintain.unref();
  app.addHook("onClose", async () => {
    clearInterval(interval);
    clearInterval(maintain);
    signal.close();
    store.db.close();
  });
  return { app, store, signal };
}
