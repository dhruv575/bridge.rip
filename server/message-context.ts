import type { Store } from "./store.ts";
export function recordReaction(
  store: Store,
  id: string,
  reactor: string,
  emoji: string,
  removed: boolean,
  at: number,
) {
  if (
    !reactor ||
    reactor.length > 100 ||
    !emoji ||
    emoji.length > 40 ||
    !Number.isSafeInteger(at)
  )
    return;
  store.db
    .prepare(
      `INSERT INTO reactions VALUES(?,?,?,?,?) ON CONFLICT(message_id,reactor) DO UPDATE SET emoji=excluded.emoji,removed=excluded.removed,event_at=excluded.event_at WHERE excluded.event_at>=reactions.event_at`,
    )
    .run(id, reactor, store.vault.text(String(store.db.prepare("SELECT user_id FROM messages WHERE id=?").get(id)?.user_id), `reaction:${id}:${reactor}`, emoji), +removed, at);
}
export function reactionSummary(store: Store, id: string, user: string) {
  const me = store.user(user)?.account;
  const groups = new Map<
    string,
    { emoji: string; count: number; mine: boolean; people: string[] }
  >();
  for (const r of store.db
    .prepare(
      "SELECT * FROM reactions WHERE message_id=? AND removed=0 ORDER BY event_at",
    )
    .all(id)) {
    const emoji = String(r.emoji),
      entry = groups.get(emoji) ?? { emoji, count: 0, mine: false, people: [] };
    entry.count++;
    entry.mine ||= r.reactor === me;
    entry.people.push(
      r.reactor === me
        ? "You"
        : String(
            store.db
              .prepare(
                "SELECT name FROM sender_names WHERE user_id=? AND sender=?",
              )
              .get(user, r.reactor)?.name ?? "Signal member",
          ),
    );
    groups.set(emoji, entry);
  }
  return [...groups.values()];
}
export function quoteSummary(store: Store, id: string, user: string) {
  const q = store.db
    .prepare(
      "SELECT q.*,m.group_id FROM message_quotes q JOIN messages m ON m.id=q.message_id WHERE q.message_id=? AND m.user_id=?",
    )
    .get(id, user);
  if (!q) return null;
  const original = store.db
    .prepare(
      "SELECT * FROM messages WHERE user_id=? AND group_id=? AND sender=? AND timestamp=? AND (expires IS NULL OR expires>?)",
    )
    .get(user, q.group_id, q.author, q.timestamp, Date.now());
  return {
    id: original?.id ?? null,
    author: q.author,
    name:
      q.author === store.user(user)?.account
        ? "You"
        : String(
            store.db
              .prepare(
                "SELECT name FROM sender_names WHERE user_id=? AND sender=?",
              )
              .get(user, q.author)?.name ?? "Signal member",
          ),
    body: original
      ? String(original.body) || "Attachment"
      : "Original message unavailable",
    timestamp: q.timestamp,
  };
}
