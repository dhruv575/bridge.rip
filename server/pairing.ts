import { randomBytes } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { digest, type Store } from "./store.ts";

export function pairingRoutes(app: FastifyInstance, store: Store) {
  const credential = (req: { headers: { authorization?: string }; cookies: Record<string, string | undefined> }) =>
    req.headers.authorization?.slice(7) ?? req.cookies.session ?? "";

  app.post("/api/pairing", { config: { rateLimit: { max: 10, timeWindow: "5 minutes" } } }, async (req, reply) => {
    if (!req.user.account) return reply.code(409).send({ error: "Link Signal on this computer first" });
    const wrappedKey = store.vault.key(req.user.id) ? z.object({ wrappedKey:z.string().min(50).max(1000) }).parse(req.body).wrappedKey : null;
    const source = digest(credential(req));
    const code = randomBytes(6).toString("hex").toUpperCase();
    const expires = Date.now() + 5 * 60_000;
    store.db.prepare("DELETE FROM pairing_codes WHERE source_session=? OR expires<=?").run(source, Date.now());
    store.db.prepare("INSERT INTO pairing_codes VALUES(?,?,?,?)").run(digest(code), source, expires, wrappedKey);
    return { code: code.match(/.{4}/g)!.join("-"), expires };
  });

  app.delete("/api/pairing", async (req) => {
    store.db.prepare("DELETE FROM pairing_codes WHERE source_session=?").run(digest(credential(req)));
    return { ok: true };
  });

  app.post("/api/pairing/redeem", { config: { rateLimit: { max: 10, timeWindow: "1 minute" } } }, async (req, reply) => {
    const { code, browser } = z.object({ code: z.string().max(32), consent: z.literal(true), browser:z.boolean().optional() }).parse(req.body);
    const normalized = code.replace(/[\s-]/g, "").toUpperCase();
    if (!/^[A-F0-9]{12}$/.test(normalized)) return reply.code(400).send({ error: "Enter the 12-character code from Bridge on your computer" });
    // No awaits inside the transaction: only one redemption can issue a session.
    store.db.exec("BEGIN IMMEDIATE");
    try {
      const row = store.db.prepare(`SELECT s.user_id,p.wrapped_key FROM pairing_codes p
        JOIN sessions s ON s.hash=p.source_session JOIN users u ON u.id=s.user_id
        WHERE p.hash=? AND p.expires>? AND s.expires>? AND u.account IS NOT NULL`)
        .get(digest(normalized), Date.now(), Date.now());
      if (!row) {
        store.db.exec("ROLLBACK");
        return reply.code(400).send({ error: "Code expired or already used. Generate a new code on your computer." });
      }
      store.db.prepare("DELETE FROM pairing_codes WHERE hash=?").run(digest(normalized));
      const token = store.issueSession(String(row.user_id));
      store.db.exec("COMMIT");
      if (browser) reply.setCookie("session", token, {httpOnly:true,secure:(process.env.PUBLIC_ORIGIN ?? "").startsWith("https:"),sameSite:"strict",path:"/",maxAge:30*86400});
      return { ...(browser ? {} : {token}), id:row.user_id, vaultKey:store.vault.key(String(row.user_id))??null, wrappedKey:row.wrapped_key };
    } catch (error) {
      store.db.exec("ROLLBACK");
      throw error;
    }
  });
}
