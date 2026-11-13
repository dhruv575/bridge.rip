import type { Store } from "./store.ts";
import { digest } from "./store.ts";
import { contentMeta } from "./content.ts";

export function ingest(store: Store, user: string, event: any) {
  const owner = store.user(user);
  if (!owner?.account || event.account !== owner.account) return;
  const envelope = event.envelope;
  if (!envelope) return;
  const sent = envelope.syncMessage?.sentMessage;
  const message = envelope.dataMessage ?? sent;
  let group = message?.groupInfo?.groupId;
  if (!group) {
    const address = sent
      ? (sent.destinationUuid ?? sent.destinationNumber ?? sent.destination)
      : (envelope.sourceUuid ?? envelope.sourceNumber ?? envelope.source);
    const peer =
      typeof address === "string" ? store.peer(user, address) : undefined;
    if (!peer) return;
    group = "dm:" + peer.recipient;
  }
  if (typeof group !== "string" || !store.permitted(user, group)) return;
  const timestamp = message.timestamp ?? envelope.timestamp;
  if (!Number.isSafeInteger(timestamp) || timestamp <= 0) return;
  const sender = sent
    ? owner.account
    : group.startsWith("dm:")
      ? group.slice(3)
      : (envelope.sourceUuid ?? envelope.sourceNumber ?? envelope.source);
  if (typeof sender !== "string") return;
  if (message.remoteDelete?.timestamp) {
    store.db
      .prepare("INSERT OR IGNORE INTO deleted_messages VALUES(?)")
      .run(
        digest(`${user}:${group}:${sender}:${message.remoteDelete.timestamp}`),
      );
    store.db
      .prepare(
        "DELETE FROM messages WHERE user_id=? AND group_id=? AND sender=? AND timestamp=?",
      )
      .run(user, group, sender, message.remoteDelete.timestamp);
    return;
  }
  // View-once content is never retained, even when it includes a caption.
  if (
    message.viewOnce ||
    (!message.message &&
      !(Array.isArray(message.attachments) && message.attachments.length))
  )
    return;
  const seconds = Math.max(0, Number(message.expiresInSeconds) || 0);
  // Expire from send time (earlier than read time) so this client never lengthens retention.
  const expires = seconds ? timestamp + seconds * 1000 : null;
  if (expires !== null && expires <= Date.now()) return;
  const id = digest(`${user}:${group}:${sender}:${timestamp}`);
  if (store.db.prepare("SELECT 1 FROM deleted_messages WHERE id=?").get(id))
    return;
  if (typeof envelope.sourceName === "string" && envelope.sourceName.trim())
    store.db
      .prepare(
        "INSERT INTO sender_names VALUES(?,?,?) ON CONFLICT(user_id,sender) DO UPDATE SET name=excluded.name",
      )
      .run(user, sender, envelope.sourceName.trim().slice(0, 200));
  store.db
    .prepare(
      "INSERT INTO messages VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET body=excluded.body",
    )
    .run(
      id,
      user,
      group,
      sender,
      (typeof message.message === "string" ? message.message : "").slice(
        0,
        20000,
      ),
      timestamp,
      +!!sent,
      expires,
    );
  if (group.startsWith("dm:"))
    store.db
      .prepare("INSERT OR IGNORE INTO direct_chats VALUES(?,?)")
      .run(user, group.slice(3));
  const meta = contentMeta(message);
  const previous = store.db
    .prepare("SELECT json FROM message_meta WHERE message_id=?")
    .get(id);
  if (previous) {
    const prior = JSON.parse(String(previous.json));
    meta.previews = meta.previews.map((p: any) => {
      const old = prior.previews?.find((q: any) => q.url === p.url);
      return old?.imageId ? { ...p, imageId: old.imageId } : p;
    });
  }
  store.db
    .prepare(
      "INSERT INTO message_meta VALUES(?,?) ON CONFLICT(message_id) DO UPDATE SET json=excluded.json",
    )
    .run(id, JSON.stringify(meta));
  return id;
}
