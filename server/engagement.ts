import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { Store, User } from "./store.ts";
import type { SignalPort } from "./signal.ts";
import { digest } from "./store.ts";
import { recordReaction } from "./message-context.ts";
import { normalizePhoto } from "./media.ts";
export function engagementRoutes(
  app: FastifyInstance,
  store: Store,
  signal: SignalPort,
  refresh: (u: User) => Promise<unknown>,
  present: (user: string, m: any) => any,
) {
  const unavailable = () => {
    throw Object.assign(Error("Message unavailable"), { statusCode: 404 });
  };
  app.get("/api/message/:id", async (req) => {
    await refresh(req.user);
    store.prune();
    const m = store.db
      .prepare("SELECT * FROM messages WHERE id=? AND user_id=?")
      .get((req.params as any).id, req.user.id);
    if (!m || !store.permitted(req.user.id, String(m.group_id)))
      return unavailable();
    return present(req.user.id, m);
  });
  app.post("/api/messages/:id/reactions", async (req) => {
    const { emoji, remove, requestId } = z
      .object({
        emoji: z.string().min(1).max(40),
        remove: z.boolean().default(false),
        requestId: z.uuid(),
      })
      .parse(req.body);
    if (
      [...new Intl.Segmenter("en", { granularity: "grapheme" }).segment(emoji)]
        .length !== 1 ||
      !/[\p{Extended_Pictographic}\p{Regional_Indicator}\u20e3]/u.test(emoji)
    )
      throw Object.assign(Error("Choose one emoji"), { statusCode: 400 });
    await refresh(req.user);
    store.prune();
    const m = store.db
      .prepare("SELECT * FROM messages WHERE id=? AND user_id=?")
      .get((req.params as any).id, req.user.id);
    if (!m || !store.permitted(req.user.id, String(m.group_id)))
      return unavailable();
    const hash = store.vault.fingerprint(JSON.stringify(["reaction", m.id, emoji, remove])),
      old = store.db
        .prepare("SELECT * FROM sends WHERE user_id=? AND request_id=?")
        .get(req.user.id, requestId);
    if (old) {
      if (old.body_hash !== hash || old.state !== "sent")
        throw Object.assign(
          Error(
            "Reaction delivery unconfirmed. Check Signal before trying again.",
          ),
          { statusCode: 409 },
        );
      return { ok: true };
    }
    store.db
      .prepare("INSERT INTO sends VALUES(?,?,?,'pending',NULL)")
      .run(req.user.id, requestId, hash);
    const group = String(m.group_id),
      result = await signal.call(req.user.id, "sendReaction", {
        account: req.user.account,
        ...(group.startsWith("dm:")
          ? { recipient: [group.slice(3)] }
          : { groupId: [group] }),
        emoji,
        remove,
        targetAuthor: m.sender,
        targetTimestamp: m.timestamp,
      });
    if (
      !Number.isSafeInteger(result?.timestamp) ||
      result.results?.some((r: any) => r.type && r.type !== "SUCCESS")
    )
      throw Object.assign(
        Error(
          "Reaction delivery unconfirmed. Check Signal before trying again.",
        ),
        { statusCode: 409 },
      );
    store.db
      .prepare(
        "UPDATE sends SET state='sent',timestamp=? WHERE user_id=? AND request_id=?",
      )
      .run(result.timestamp, req.user.id, requestId);
    if (store.db.prepare("SELECT 1 FROM messages WHERE id=?").get(m.id))
      recordReaction(
        store,
        String(m.id),
        req.user.account!,
        emoji,
        remove,
        result.timestamp,
      );
    return { ok: true };
  });
  app.put(
    "/api/admin/people/:id/image",
    { bodyLimit: 12 * 1024 * 1024 },
    async (req, reply) => {
      if (!req.user.admin)
        return reply
          .code(403)
          .send({ error: "Backend administrator access required" });
      const id = z
        .uuid()
        .parse((req.params as any).id)
        .toLowerCase();
      if (!Buffer.isBuffer(req.body))
        return reply.code(400).send({ error: "Upload image bytes" });
      const image = await normalizePhoto(req.body);
      store.db
        .prepare(
          "INSERT INTO shared_people VALUES(?,?,?,?,?) ON CONFLICT(person_id) DO UPDATE SET image=excluded.image,width=excluded.width,height=excluded.height,updated=excluded.updated",
        )
        .run(id, image.data, image.width, image.height, Date.now());
      return { ok: true, id };
    },
  );
  app.delete("/api/admin/people/:id/image", async (req, reply) => {
    if (!req.user.admin)
      return reply
        .code(403)
        .send({ error: "Backend administrator access required" });
    store.db.prepare("DELETE FROM shared_people WHERE person_id=?").run(
      z
        .uuid()
        .parse((req.params as any).id)
        .toLowerCase(),
    );
    return { ok: true };
  });
}
