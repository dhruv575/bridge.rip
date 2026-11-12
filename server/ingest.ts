import type { Store } from "./store.ts";
import { digest } from "./store.ts";

export function ingest(store: Store, user: string, event: any) {
  const owner = store.user(user);
  if (!owner?.account || event.account !== owner.account) return;
  const envelope = event.envelope;
  if (!envelope) return;
  const sent = envelope.syncMessage?.sentMessage;
  const message = envelope.dataMessage ?? sent;
  const group = message?.groupInfo?.groupId;
  if (typeof group !== "string" || !store.permitted(user, group)) return;
  const timestamp = message.timestamp ?? envelope.timestamp;
  if (!Number.isSafeInteger(timestamp) || timestamp <= 0) return;
  const sender = sent
    ? owner.account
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
  // Never retain view-once content or attachment pointers. This release is text-only.
  if (
    message.viewOnce ||
    typeof message.message !== "string" ||
    !message.message
  )
    return;
  const seconds = Math.max(0, Number(message.expiresInSeconds) || 0);
  // Expire from send time (earlier than read time) so this client never lengthens retention.
  const expires = seconds ? timestamp + seconds * 1000 : null;
  if (expires !== null && expires <= Date.now()) return;
  const id = digest(`${user}:${group}:${sender}:${timestamp}`);
  if (store.db.prepare("SELECT 1 FROM deleted_messages WHERE id=?").get(id))
    return;
  store.db
    .prepare("INSERT OR IGNORE INTO messages VALUES(?,?,?,?,?,?,?,?)")
    .run(
      id,
      user,
      group,
      sender,
      message.message.slice(0, 20000),
      timestamp,
      +!!sent,
      expires,
    );
}
