import type { Store } from "./store.ts";
export type SearchInput = {
  q?: string;
  group?: string;
  sender?: string;
  after?: number;
  before?: number;
  has?: "file" | "link";
  offset?: number;
  limit?: number;
  any?: boolean;
};
const quoted = (s: string) => '"' + s.replaceAll('"', '""') + '"';
export function parseSearch(query: string) {
  const filters: Record<string, string> = {},
    words: string[] = [];
  for (const m of query.matchAll(
    /(?:(from|in|after|before|has):)?("[^"]*"|\S+)/g,
  )) {
    if (m[1]) filters[m[1]] = m[2].replace(/^"|"$/g, "");
    else words.push(m[2]);
  }
  return { filters, words };
}
export function searchMessages(
  store: Store,
  user: string,
  input: SearchInput = {},
) {
  const { filters, words } = parseSearch(input.q ?? "");
  const args: any[] = [user],
    where = ["m.user_id=?"];
  const group = input.group ?? filters.in,
    sender = input.sender ?? filters.from;
  if (group) {
    where.push(
      "(m.group_id=? OR m.group_id IN (SELECT group_id FROM memberships WHERE user_id=? AND name LIKE ?))",
    );
    args.push(group, user, "%" + group + "%");
  }
  if (sender) {
    where.push(
      "(m.sender=? OR m.sender IN (SELECT sender FROM sender_names WHERE user_id=? AND name LIKE ?))",
    );
    args.push(sender, user, "%" + sender + "%");
  }
  for (const [field, symbol] of [
    ["after", ">="],
    ["before", "<"],
  ] as const) {
    const raw =
      input[field] ?? (filters[field] ? Date.parse(filters[field]) : undefined);
    if (raw !== undefined) {
      if (!Number.isFinite(raw))
        throw Object.assign(Error("Use dates such as after:2026-10-01"), {
          statusCode: 400,
        });
      where.push("m.timestamp" + symbol + "?");
      args.push(raw);
    }
  }
  const has = input.has ?? filters.has;
  if (has === "file")
    where.push("EXISTS(SELECT 1 FROM files f WHERE f.message_id=m.id)");
  if (has === "link")
    where.push("(m.body LIKE '%http://%' OR m.body LIKE '%https://%')");
  let join = "";
  if (words.length) {
    const tokens = words
      .flatMap((w) =>
        w.startsWith('"')
          ? [quoted(w.slice(1, -1))]
          : (w.match(/[\p{L}\p{N}_]+/gu)?.map((t) => quoted(t) + "*") ?? []),
      )
      .slice(0, 30);
    if (!tokens.length) return { messages: [], total: 0, hasMore: false };
    join = " JOIN message_search s ON s.message_id=m.id";
    where.push("message_search MATCH ?");
    args.push(tokens.join(input.any ? " OR " : " AND "));
  }
  const clause = where.join(" AND "),
    total = Number(
      store.db
        .prepare(
          "SELECT count(*) n FROM messages m" + join + " WHERE " + clause,
        )
        .get(...args)!.n,
    );
  const limit = Math.min(input.limit ?? 50, 150),
    offset = input.offset ?? 0;
  const messages = store.db
    .prepare(
      "SELECT m.* FROM messages m" +
        join +
        " WHERE " +
        clause +
        (join
          ? " ORDER BY bm25(message_search),m.timestamp DESC"
          : " ORDER BY m.timestamp DESC,m.id DESC") +
        " LIMIT ? OFFSET ?",
    )
    .all(...args, limit, offset);
  return { messages, total, hasMore: offset + messages.length < total };
}
