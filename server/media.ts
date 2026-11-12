import sharp from "sharp";
import { lstat, readFile, unlink, readdir } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { digest, type Store } from "./store.ts";
import { ingest } from "./ingest.ts";

export const MAX_PHOTO_BYTES = 12 * 1024 * 1024;
const photoTypes = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);
export const isPhoto = (a: any) =>
  a &&
  typeof a.id === "string" &&
  photoTypes.has(a.contentType) &&
  (!a.size || a.size <= MAX_PHOTO_BYTES);
export async function normalizePhoto(bytes: Buffer) {
  if (!bytes.length || bytes.length > MAX_PHOTO_BYTES)
    throw new Error("Photo size unsupported");
  const { data, info } = await sharp(bytes, {
    limitInputPixels: 40_000_000,
    animated: false,
  })
    .rotate()
    .resize({
      width: 2048,
      height: 2048,
      fit: "inside",
      withoutEnlargement: true,
    })
    .webp({ quality: 85 })
    .toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}
export function attachmentPath(dir: string, user: string, id: string) {
  if (
    !/^[A-Za-z0-9_-]+$/.test(user) ||
    !id || /[\\/\0]/.test(id) ||
    (process.platform === "win32" && id.includes(":")) ||
    id === "." ||
    id === ".."
  )
    return null;
  const root = resolve(dir, "signal", user, "attachments"),
    file = resolve(root, id);
  return dirname(file) === root ? file : null;
}
function pointers(
  value: any,
  found = new Set<string>(),
  depth = 0,
): Set<string> {
  if (!value || typeof value !== "object" || depth > 12) return found;
  if (typeof value.id === "string" && typeof value.contentType === "string")
    found.add(value.id);
  for (const v of Object.values(value)) pointers(v, found, depth + 1);
  return found;
}
export async function receiveMedia(store: Store, user: string, event: any) {
  const ids = pointers(event);
  try {
    const messageId = ingest(store, user, event);
    if (!messageId) return;
    const m =
      event.envelope?.dataMessage ?? event.envelope?.syncMessage?.sentMessage;
    for (const a of (Array.isArray(m?.attachments) ? m.attachments : [])
      .filter(isPhoto)
      .slice(0, 12)) {
      const file = attachmentPath(store.dir, user, a.id);
      if (!file) continue;
      try {
        const stat = await lstat(file);
        if (
          !stat.isFile() ||
          stat.isSymbolicLink() ||
          stat.size > MAX_PHOTO_BYTES
        )
          continue;
        const photo = await normalizePhoto(await readFile(file));
        // Re-check after decoding: removal, expiry or deletion may have happened.
        const row = store.db
          .prepare(
            "SELECT group_id,expires FROM messages WHERE id=? AND user_id=?",
          )
          .get(messageId, user);
        if (
          !row ||
          !store.permitted(user, String(row.group_id)) ||
          (row.expires && Number(row.expires) <= Date.now())
        )
          continue;
        store.db
          .prepare(
            "INSERT OR IGNORE INTO photos(id,message_id,data,width,height) VALUES(?,?,?,?,?)",
          )
          .run(
            digest(`${messageId}:${a.id}`),
            messageId,
            photo.data,
            photo.width,
            photo.height,
          );
      } catch {
        /* Missing, oversized and unsupported images never expose source paths. */
      }
    }
  } finally {
    // signal-cli downloads before emitting the event. Purge every referenced
    // attachment, including DMs, unselected groups and view-once messages.
    for (const id of ids)
      for (const suffix of ["", ".preview"]) {
        const file = attachmentPath(store.dir, user, id + suffix);
        if (file) await unlink(file).catch(() => {});
      }
  }
}
export async function sweepSpool(dir: string) {
  const root = resolve(dir, "signal");
  for (const user of await readdir(root, { withFileTypes: true }).catch(
    () => [],
  )) {
    if (!user.isDirectory() || user.isSymbolicLink()) continue;
    const folder = resolve(root, user.name, "attachments");
    for (const file of await readdir(folder, { withFileTypes: true }).catch(
      () => [],
    )) {
      const target = attachmentPath(dir, user.name, file.name);
      if (!target || !file.isFile()) continue;
      const stat = await lstat(target).catch(() => null);
      if (stat && Date.now() - stat.mtimeMs > 600000)
        await unlink(target).catch(() => {});
    }
  }
}
