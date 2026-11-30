import type { Message } from "./types";
// Polling must not invalidate a quiet conversation or every unchanged message.
export function reconcileMessages(previous: Message[], incoming: Message[]) {
  const byId = new Map(previous.map((message) => [message.id, message]));
  const next = incoming.map((message) => {
    const old = byId.get(message.id);
    return old && JSON.stringify(old) === JSON.stringify(message)
      ? old
      : message;
  });
  return next.length === previous.length &&
    next.every((message, index) => message === previous[index])
    ? previous
    : next;
}
