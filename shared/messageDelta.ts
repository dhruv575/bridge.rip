import type { Message } from "./types";
export type MessageDelta = {
  reset: boolean;
  cursor: number;
  hasMore: boolean;
  hasOlder?: boolean;
  messages: Message[];
  removed: string[];
};
export function mergeMessageDelta(
  previous: Message[],
  delta: MessageDelta,
  keepOlderOnInitial = false,
) {
  if (
    !delta.reset &&
    !delta.messages.length &&
    !delta.removed.length &&
    !previous.some((m) => m.expires && m.expires <= Date.now())
  )
    return previous;
  const removed = new Set([
    ...delta.removed,
    ...previous
      .filter((m) => m.expires && m.expires <= Date.now())
      .map((m) => m.id),
  ]);
  const floor = previous[0]?.timestamp ?? 0;
  const byId = new Map(
    (delta.reset && !keepOlderOnInitial ? [] : previous).map((m) => [m.id, m]),
  );
  for (const id of delta.removed) byId.delete(id);
  for (const m of delta.messages)
    if (delta.reset || byId.has(m.id) || !floor || m.timestamp >= floor)
      byId.set(m.id, m);
  return [...byId.values()]
    .filter((m) => !m.expires || m.expires > Date.now())
    .map((m) =>
      m.quote?.id && removed.has(m.quote.id)
        ? {
            ...m,
            quote: {
              ...m.quote,
              id: null,
              body: "Original message unavailable",
            },
          }
        : m,
    )
    .sort((a, b) => a.timestamp - b.timestamp || a.id.localeCompare(b.id));
}
