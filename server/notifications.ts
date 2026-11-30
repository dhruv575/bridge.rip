import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { digest, type Store } from "./store.ts";

const tokenSchema = z
  .string()
  .max(256)
  .regex(/^(ExponentPushToken|ExpoPushToken)\[[A-Za-z0-9_-]+\]$/);
const MAX_AGE = 60 * 60 * 1000;
type Preview = { title: string; body: string; created: number };
type Job = {
  message_id: string;
  token: string;
  session_hash: string;
  previews: number;
  user_id: string;
  group_id: string;
  timestamp: number;
  attempts: number;
  ticket: string | null;
  created: number;
  expires: number | null;
};
type Transport = (path: "send" | "getReceipts", body: unknown) => Promise<any>;

export async function expoTransport(
  path: "send" | "getReceipts",
  body: unknown,
) {
  const response = await fetch(`https://exp.host/--/api/v2/push/${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(process.env.EXPO_ACCESS_TOKEN
        ? { Authorization: `Bearer ${process.env.EXPO_ACCESS_TOKEN}` }
        : {}),
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error("Push provider unavailable");
  return response.json();
}

/** Durable references only. Preview plaintext lives in bounded memory, never SQLite. */
export class PushDelivery {
  private previews = new Map<string, Preview>();
  private running?: Promise<void>;
  private stopped = false;
  constructor(
    private store: Store,
    private transport: Transport = expoTransport,
  ) {
    store.db
      .exec(`CREATE TABLE IF NOT EXISTS push_devices(token TEXT PRIMARY KEY,session_hash TEXT NOT NULL REFERENCES sessions(hash) ON DELETE CASCADE,previews INTEGER NOT NULL DEFAULT 1,created INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS push_jobs(message_id TEXT NOT NULL REFERENCES messages(id) ON DELETE CASCADE,token TEXT NOT NULL REFERENCES push_devices(token) ON DELETE CASCADE,session_hash TEXT NOT NULL,state TEXT NOT NULL DEFAULT 'pending',attempts INTEGER NOT NULL DEFAULT 0,next_attempt INTEGER NOT NULL,ticket TEXT,created INTEGER NOT NULL,PRIMARY KEY(message_id,token));
      CREATE INDEX IF NOT EXISTS push_pending ON push_jobs(state,next_attempt);`);
  }
  enqueue(user: string, id: string, event: any) {
    const m = this.store.db
      .prepare("SELECT * FROM messages WHERE id=? AND user_id=? AND outgoing=0")
      .get(id, user);
    // Backfill, edits and delayed history should never flood notification center.
    if (
      !m ||
      Number(m.timestamp) < Date.now() - MAX_AGE ||
      !event.envelope?.dataMessage ||
      event.envelope.dataMessage.reaction
    )
      return;
    const name =
      typeof event.envelope.sourceName === "string"
        ? event.envelope.sourceName.trim().slice(0, 80)
        : "New message";
    const text = event.envelope.dataMessage.message;
    this.previews.set(id, {
      title: name || "New message",
      body:
        typeof text === "string" && text.trim()
          ? [...text].slice(0, 180).join("")
          : "Sent an attachment",
      created: Date.now(),
    });
    while (this.previews.size > 500)
      this.previews.delete(this.previews.keys().next().value!);
    this.store.db
      .prepare(
        `INSERT OR IGNORE INTO push_jobs(message_id,token,session_hash,next_attempt,created)
      SELECT ?,d.token,d.session_hash,?,? FROM push_devices d JOIN sessions s ON s.hash=d.session_hash WHERE s.user_id=? AND s.expires>?`,
      )
      .run(id, Date.now(), Date.now(), user, Date.now());
  }
  flush() {
    if (this.stopped) return Promise.resolve();
    return (this.running ??= this.work().finally(() => {
      this.running = undefined;
    }));
  }
  async close() {
    this.stopped = true;
    await this.running;
    this.previews.clear();
  }
  private async work() {
    const now = Date.now(),
      db = this.store.db;
    for (const [id, preview] of this.previews)
      if (preview.created < now - MAX_AGE) this.previews.delete(id);
    db.prepare("DELETE FROM push_jobs WHERE created<?").run(now - 86400000);
    const jobs = db
      .prepare(
        `SELECT j.*,d.previews,m.user_id,m.group_id,m.timestamp,m.expires FROM push_jobs j
      JOIN push_devices d ON d.token=j.token AND d.session_hash=j.session_hash
      JOIN sessions s ON s.hash=d.session_hash AND s.expires>?
      JOIN messages m ON m.id=j.message_id AND m.user_id=s.user_id
      WHERE j.state IN ('pending','receipt') AND j.next_attempt<=? ORDER BY j.next_attempt LIMIT 50`,
      )
      .all(now, now) as unknown as Job[];
    for (const job of jobs) {
      if (this.stopped) break;
      const device = db
        .prepare(
          "SELECT d.previews FROM push_devices d JOIN sessions s ON s.hash=d.session_hash WHERE d.token=? AND d.session_hash=? AND s.expires>?",
        )
        .get(job.token, job.session_hash, Date.now());
      if (!device) continue;
      const message = db
        .prepare(
          "SELECT expires FROM messages WHERE id=? AND user_id=? AND outgoing=0",
        )
        .get(job.message_id, job.user_id);
      if (!message) continue;
      job.expires = message.expires == null ? null : Number(message.expires);
      const done = () =>
        db
          .prepare(
            "UPDATE push_jobs SET state='done' WHERE message_id=? AND token=? AND session_hash=?",
          )
          .run(job.message_id, job.token, job.session_hash);
      const retry = () =>
        db
          .prepare(
            "UPDATE push_jobs SET attempts=attempts+1,next_attempt=? WHERE message_id=? AND token=? AND session_hash=?",
          )
          .run(
            Date.now() + Math.min(900000, 5000 * 2 ** job.attempts),
            job.message_id,
            job.token,
            job.session_hash,
          );
      const read = db
        .prepare(
          "SELECT last_read FROM read_state WHERE user_id=? AND group_id=?",
        )
        .get(job.user_id, job.group_id);
      if (
        !this.store.permitted(job.user_id, job.group_id) ||
        (job.expires && job.expires <= Date.now()) ||
        (!job.ticket &&
          (job.created < now - MAX_AGE ||
            Number(read?.last_read ?? 0) >= job.timestamp)) ||
        job.attempts >= 8
      ) {
        done();
        continue;
      }
      try {
        let result: any;
        if (job.ticket) {
          const response = await this.transport("getReceipts", {
            ids: [job.ticket],
          });
          result = response.data?.[job.ticket];
          if (!result) {
            retry();
            continue;
          }
        } else {
          const preview = device.previews
            ? this.previews.get(job.message_id)
            : undefined;
          const unread = db
            .prepare(
              `SELECT m.group_id,COUNT(*) AS n FROM messages m LEFT JOIN read_state r ON r.user_id=m.user_id AND r.group_id=m.group_id WHERE m.user_id=? AND m.outgoing=0 AND m.timestamp>COALESCE(r.last_read,0) AND (m.expires IS NULL OR m.expires>?) GROUP BY m.group_id`,
            )
            .all(job.user_id, Date.now())
            .reduce(
              (sum, row) =>
                sum +
                (this.store.permitted(job.user_id, String(row.group_id))
                  ? Number(row.n)
                  : 0),
              0,
            );
          const response = await this.transport("send", [
            {
              to: job.token,
              title: preview?.title ?? "Bridge",
              body: preview?.body ?? "New message",
              sound: "default",
              categoryId: "bridge-message",
              channelId: "messages",
              threadId: digest(job.user_id + ":" + job.group_id),
              collapseId: job.message_id,
              priority: "high",
              badge: Math.min(9999, unread),
              ttl: Math.max(
                1,
                Math.min(
                  3600,
                  Math.floor(((job.expires ?? Date.now() + MAX_AGE) - Date.now()) / 1000),
                ),
              ),
              data: {
                kind: "bridge-message",
                account: job.user_id,
                group: job.group_id,
                message: job.message_id,
              },
            },
          ]);
          result = response.data?.[0];
          if (result?.status === "ok" && typeof result.id === "string") {
            db.prepare(
              "UPDATE push_jobs SET state='receipt',ticket=?,next_attempt=?,attempts=0 WHERE message_id=? AND token=? AND session_hash=?",
            ).run(
              result.id,
              Date.now() + 900000,
              job.message_id,
              job.token,
              job.session_hash,
            );
            continue;
          }
        }
        if (result?.details?.error === "DeviceNotRegistered")
          db.prepare(
            "DELETE FROM push_devices WHERE token=? AND session_hash=?",
          ).run(job.token, job.session_hash);
        else if (
          result?.status === "ok" ||
          ["MessageTooBig", "InvalidCredentials", "MismatchSenderId"].includes(
            result?.details?.error,
          )
        )
          done();
        else retry();
      } catch {
        retry();
      }
    }
  }
}

export function notificationRoutes(app: FastifyInstance, store: Store) {
  const sessionHash = (req: {
    headers: { authorization?: string };
    cookies: Record<string, string | undefined>;
  }) =>
    digest(
      req.headers.authorization?.startsWith("Bearer ")
        ? req.headers.authorization.slice(7)
        : (req.cookies.session ?? ""),
    );
  app.post("/api/notifications/device", async (req) => {
    const { token, previews } = z
      .object({ token: tokenSchema, previews: z.boolean().default(true) })
      .parse(req.body);
    const hash = sessionHash(req);
    const exists = store.db
      .prepare(
        "SELECT 1 FROM sessions WHERE hash=? AND user_id=? AND expires>?",
      )
      .get(hash, req.user.id, Date.now());
    if (!exists)
      throw Object.assign(Error("Session expired"), { statusCode: 401 });
    const old = store.db
      .prepare("SELECT session_hash FROM push_devices WHERE token=?")
      .get(token);
    if (old && old.session_hash !== hash)
      store.db.prepare("DELETE FROM push_devices WHERE token=?").run(token);
    const count = store.db
      .prepare("SELECT COUNT(*) AS n FROM push_devices WHERE session_hash=?")
      .get(hash);
    if (Number(count?.n) >= 5 && !old)
      throw Object.assign(Error("Too many notification devices"), {
        statusCode: 429,
      });
    store.db
      .prepare(
        "INSERT INTO push_devices VALUES(?,?,?,?) ON CONFLICT(token) DO UPDATE SET previews=excluded.previews",
      )
      .run(token, hash, +previews, Date.now());
    return { enabled: true, previews };
  });
  app.delete("/api/notifications/device", async (req) => {
    const { token } = z.object({ token: tokenSchema }).parse(req.body);
    store.db
      .prepare("DELETE FROM push_devices WHERE token=? AND session_hash=?")
      .run(token, sessionHash(req));
    return { enabled: false };
  });
}
