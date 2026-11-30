import sharp from "sharp";
import { lstat, readFile, unlink, readdir } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { digest, type Store } from "./store.ts";
import { safeUrl } from "./content.ts";
import { ingest } from "./ingest.ts";
import { saveFile, MAX_FILE_BYTES } from "./files.ts";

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
export async function normalizePhoto(bytes: Buffer, edge = 2048, quality = 85) {
  if (!bytes.length || bytes.length > MAX_PHOTO_BYTES)
    throw new Error("Photo size unsupported");
  const { data, info } = await sharp(bytes, {
    limitInputPixels: 40_000_000,
    animated: false,
  })
    .rotate()
    .resize({
      width: edge,
      height: edge,
      fit: "inside",
      withoutEnlargement: true,
    })
    .webp({ quality })
    .toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}
export function attachmentPath(dir: string, user: string, id: string) {
  if (
    !/^[A-Za-z0-9_-]+$/.test(user) ||
    !id ||
    /[\\/\0]/.test(id) ||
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
export async function receiveMedia(store: Store, user: string, event: any, onMessage?: (id: string) => void) {
  const ids = pointers(event);
  try {
    const messageId = ingest(store, user, event);
    if (!messageId) return;
    onMessage?.(messageId);
    const m =
      event.envelope?.dataMessage ?? event.envelope?.syncMessage?.sentMessage;
    for (const a of (Array.isArray(m?.attachments) ? m.attachments : []).slice(
      0,
      10,
    )) {
      if (typeof a?.id !== "string") continue;
      const file = attachmentPath(store.dir, user, a.id);
      if (!file) continue;
      try {
        const stat = await lstat(file);
        if (
          !stat.isFile() ||
          stat.isSymbolicLink() ||
          stat.size > MAX_FILE_BYTES
        )
          continue;
        const bytes = await readFile(file);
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
        await saveFile(store, user, messageId, bytes, a.filename ?? a.id, a.id);
      } catch {
        /* Missing, oversized and unsupported images never expose source paths. */
      }
    }
    const metaRow = store.db
      .prepare("SELECT json FROM message_meta WHERE message_id=?")
      .get(messageId);
    if (metaRow) {
      const meta = JSON.parse(String(metaRow.json));
      for (let i = 0; i < Math.min(m?.previews?.length ?? 0, 5); i++) {
        const preview = m.previews[i],
          file =
            typeof preview?.image?.id === "string"
              ? attachmentPath(store.dir, user, preview.image.id)
              : null;
        const index = store.vault.key(user) ? i : meta.previews.findIndex((p: any) => p.url === safeUrl(preview.url));
        if (!file || index < 0) continue;
        try {
          const stat = await lstat(file);
          if (
            !stat.isFile() ||
            stat.isSymbolicLink() ||
            stat.size > MAX_PHOTO_BYTES
          )
            continue;
          const photo = await normalizePhoto(await readFile(file));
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
          const id = digest(messageId + ":preview:" + i);
          store.db
            .prepare("INSERT OR REPLACE INTO photos VALUES(?,?,?,?,?)")
            .run(id, messageId, store.vault.bytes(user, `photo:${id}`, photo.data), photo.width, photo.height);
          meta.previews[index].imageId = id;
        } catch {}
      }
      store.db
        .prepare("UPDATE message_meta SET json=? WHERE message_id=?")
        .run(JSON.stringify(meta), messageId);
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
