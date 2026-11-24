import {ingestReadSync} from "./read-sync.ts";
import type { Store } from "./store.ts";
import { digest } from "./store.ts";
import { recordReaction } from "./message-context.ts";
import { contentMeta } from "./content.ts";

export function ingest(store: Store, user: string, event: any) {
  const owner = store.user(user);
  if (!owner?.account || event.account !== owner.account) return;
  const envelope = event.envelope;
  if (!envelope) return;
  ingestReadSync(store,user,event);
  const sent = envelope.syncMessage?.sentMessage;
  const message = envelope.dataMessage ?? sent;
  if(!message)return;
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
  if (message.reaction) {
    const r = message.reaction,
      author =
        r.targetAuthorNumber === owner.account
          ? owner.account
          : (r.targetAuthorUuid ?? r.targetAuthorNumber ?? r.targetAuthor);
    const target = store.db
      .prepare(
        "SELECT id FROM messages WHERE user_id=? AND group_id=? AND sender=? AND timestamp=? AND (expires IS NULL OR expires>?)",
      )
      .get(user, group, author ?? "", r.targetSentTimestamp ?? 0, Date.now());
    if (target)
      recordReaction(
        store,
        String(target.id),
        sender,
        r.emoji,
        !!r.isRemove,
        timestamp,
      );
    if (typeof envelope.sourceName === "string" && envelope.sourceName.trim())
      store.db
        .prepare(
          "INSERT INTO sender_names VALUES(?,?,?) ON CONFLICT(user_id,sender) DO UPDATE SET name=excluded.name",
        )
        .run(user, sender, envelope.sourceName.trim().slice(0, 200));
    return;
  }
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
      store.vault.text(user, `body:${id}`, (typeof message.message === "string" ? message.message : "").slice(
        0,
        20000,
      )),
      timestamp,
      +!!sent,
      expires,
    );
  if (group.startsWith("dm:"))
    store.db
      .prepare("INSERT OR IGNORE INTO direct_chats VALUES(?,?)")
      .run(user, group.slice(3));
  const quote = message.quote;
  if (quote && Number.isSafeInteger(quote.id)) {
    const author =
      quote.authorNumber === owner.account
        ? owner.account
        : (quote.authorUuid ?? quote.authorNumber ?? quote.author);
    if (typeof author === "string")
      store.db
        .prepare(
          "INSERT INTO message_quotes VALUES(?,?,?) ON CONFLICT(message_id) DO UPDATE SET author=excluded.author,timestamp=excluded.timestamp",
        )
        .run(id, author, quote.id);
  }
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
    .run(id, JSON.stringify(store.vault.metadata(user, id, meta)));
  return id;
}
