import { randomUUID } from "node:crypto";
import { fileTypeFromBuffer } from "file-type";
import type { FastifyInstance } from "fastify";
import type { Store, User } from "./store.ts";
import { digest } from "./store.ts";
import { normalizePhoto } from "./media.ts";
import { encryptedBytes } from "./vault.ts";
export const MAX_FILE_BYTES = 25 * 1024 * 1024;
export const cleanFilename = (value: unknown) =>
  typeof value === "string"
    ? value.replace(/[\\/\x00-\x1f\x7f]/g, "_").slice(0, 180) || "attachment"
    : "attachment";
export async function inspectFile(bytes: Buffer, name: unknown) {
  if (!bytes.length || bytes.length > MAX_FILE_BYTES)
    throw Object.assign(new Error("Files must be between 1 byte and 25 MB."), {
      statusCode: 413,
    });
  const detected = await fileTypeFromBuffer(bytes).catch(() => undefined);
  return {
    name: cleanFilename(name),
    mime: detected?.mime ?? "application/octet-stream",
    data: bytes,
  };
}
export async function saveFile(
  store: Store,
  user: string,
  messageId: string,
  bytes: Buffer,
  name: unknown,
  sourceId: string = randomUUID(),
) {
  const file = await inspectFile(bytes, name);
  let photo: Awaited<ReturnType<typeof normalizePhoto>> | undefined;
  if (
    ["image/jpeg", "image/png", "image/webp", "image/gif"].includes(file.mime)
  )
    photo = await normalizePhoto(bytes).catch(() => undefined);
  const thumbnail=photo?await normalizePhoto(photo.data,640,68).catch(()=>undefined):undefined;
  const message = store.db
    .prepare("SELECT group_id,expires FROM messages WHERE id=? AND user_id=?")
    .get(messageId, user);
  if (
    !message ||
    !store.permitted(user, String(message.group_id)) ||
    (message.expires && Number(message.expires) <= Date.now())
  )
    return;
  const id = digest(messageId + ":file:" + sourceId);
  const photoId = photo ? digest(id + ":preview") : null;
  if (photo)
    store.db
      .prepare("INSERT OR IGNORE INTO photos VALUES(?,?,?,?,?)")
      .run(photoId, messageId, store.vault.bytes(user, `photo:${photoId}`, photo.data), photo.width, photo.height);
  if(thumbnail)store.db.prepare("INSERT OR IGNORE INTO photo_thumbnails VALUES(?,?)").run(photoId,store.vault.bytes(user,`photo:${photoId}:thumbnail`,thumbnail.data));
  store.db
    .prepare("INSERT OR IGNORE INTO files VALUES(?,?,?,?,?,?)")
    .run(id, messageId, store.vault.text(user, `filename:${id}`, file.name), file.mime, store.vault.bytes(user, `file:${id}`, bytes), photoId);
  store.db.prepare("INSERT OR IGNORE INTO file_lengths VALUES(?,?)").run(id,bytes.length);
  return id;
}
export function fileRoutes(
  app: FastifyInstance,
  store: Store,
  refresh: (user: User) => Promise<unknown>,
) {
  app.addContentTypeParser(
    "application/octet-stream",
    { parseAs: "buffer" },
    (_req, body, done) => done(null, body),
  );
  app.post(
    "/api/uploads",
    { bodyLimit: MAX_FILE_BYTES },
    async (req, reply) => {
      const group = (req.query as any)?.group;
      if (typeof group !== "string")
        return reply.code(400).send({ error: "Choose a conversation" });
      await refresh(req.user);
      store.prune();
      if (!store.permitted(req.user.id, group))
        return reply.code(403).send({ error: "Conversation unavailable" });
      const quota = store.db
        .prepare(
          "SELECT COALESCE(SUM(length(data)),0) AS bytes FROM uploads WHERE user_id=?",
        )
        .get(req.user.id)!;
      if (
        Number(quota.bytes) +
          (Buffer.isBuffer(req.body) ? req.body.length : 0) >
        100 * 1024 * 1024
      )
        return reply
          .code(413)
          .send({ error: "Remove pending uploads before adding more files" });
      let name;
      try {
        name = decodeURIComponent(
          String(req.headers["x-file-name"] ?? "attachment"),
        );
      } catch {
        return reply.code(400).send({ error: "Invalid filename" });
      }
      if (!Buffer.isBuffer(req.body))
        return reply.code(400).send({ error: "Upload a file" });
      const file = await inspectFile(req.body, name),
        id = randomUUID();
      if (
        !store.session(
          req.headers.authorization?.slice(7) ?? req.cookies.session ?? "",
        ) ||
        !store.permitted(req.user.id, group)
      )
        return reply.code(403).send({ error: "Conversation unavailable" });
      const latest = store.db
        .prepare(
          "SELECT COALESCE(SUM(length(data)),0) AS bytes FROM uploads WHERE user_id=?",
        )
        .get(req.user.id)!;
      if (Number(latest.bytes) + file.data.length > 100 * 1024 * 1024)
        return reply
          .code(413)
          .send({ error: "Remove pending uploads before adding more files" });
      store.db
        .prepare("INSERT INTO uploads VALUES(?,?,?,?,?,?,?,NULL)")
        .run(
          id,
          req.user.id,
          group,
          store.vault.uploadName(file.name),
          file.mime,
          store.vault.upload(file.data),
          Date.now() + 3600000,
        );
      return { id, name: file.name, mime: file.mime, size: file.data.length };
    },
  );
  app.delete("/api/uploads/:id", async (req) => {
    store.db
      .prepare(
        "DELETE FROM uploads WHERE id=? AND user_id=? AND request_id IS NULL",
      )
      .run((req.params as any).id, req.user.id);
    return { ok: true };
  });
  app.get("/api/files/:id", async (req, reply) => {
    await refresh(req.user);
    store.prune();
    const file = store.db
      .prepare(
        "SELECT f.*,m.group_id FROM files f JOIN messages m ON m.id=f.message_id WHERE f.id=? AND m.user_id=?",
      )
      .get((req.params as any).id, req.user.id);
    if (!file || !store.permitted(req.user.id, String(file.group_id)))
      return reply.code(404).send({ error: "File unavailable" });
    if (encryptedBytes(file.data as Uint8Array)) return { encrypted: Buffer.from(file.data as Uint8Array).toString(), context: `file:${file.id}`, mime: String(file.mime) };
    const bytes = Buffer.from(file.data as Uint8Array),
      inline =
        (req.query as any)?.inline === "1" &&
        [
          "video/mp4",
          "video/webm",
          "audio/mpeg",
          "audio/ogg",
          "audio/mp4",
          "audio/wav",
          "audio/x-wav",
          "audio/flac",
        ].includes(String(file.mime));
    reply
      .header("Content-Security-Policy", "sandbox; default-src 'none'")
      .header("Cross-Origin-Resource-Policy", "same-origin")
      .header(
        "Content-Disposition",
        `${inline ? "inline" : "attachment"}; filename="attachment"; filename*=UTF-8''${encodeURIComponent(String(file.name)).replace(/'/g, "%27")}`,
      )
      .type(inline ? String(file.mime) : "application/octet-stream");
    if (inline && req.headers.range) {
      const match = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range);
      if (!match)
        return reply
          .code(416)
          .header("Content-Range", `bytes */${bytes.length}`)
          .send();
      const start = Number(match[1]),
        end = Math.min(
          match[2] ? Number(match[2]) : bytes.length - 1,
          bytes.length - 1,
        );
      if (start > end || start >= bytes.length)
        return reply
          .code(416)
          .header("Content-Range", `bytes */${bytes.length}`)
          .send();
      return reply
        .code(206)
        .header("Accept-Ranges", "bytes")
        .header("Content-Range", `bytes ${start}-${end}/${bytes.length}`)
        .send(bytes.subarray(start, end + 1));
    }
    return reply.header("Accept-Ranges", "bytes").send(bytes);
  });
}
