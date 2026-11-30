import type { Message } from "../shared/types";

const identity = (value: string) => value.trim().replace(/^aci:/i, "").toLowerCase();

export function messageAttention(message: Message, selfIds: readonly string[], outgoingIds: ReadonlySet<string> = new Set()): "mention" | "reply" | null {
  if (message.outgoing) return null;
  const mine = new Set(selfIds.filter(Boolean).map(identity));
  if (message.mentions?.some(m => m.length > 0 && m.start >= 0 && m.start + m.length <= message.body.length && mine.has(identity(m.recipient)))) return "mention";
  if (message.quote && (mine.has(identity(message.quote.author)) || (!!message.quote.id && outgoingIds.has(message.quote.id)))) return "reply";
  return null;
}

export function groupsWithPrevious(message: Message, previous?: Message) {
  return !!previous && !message.quote && previous.sender === message.sender && previous.outgoing === message.outgoing &&
    message.timestamp >= previous.timestamp && message.timestamp - previous.timestamp < 300000 &&
    new Date(previous.timestamp).toDateString() === new Date(message.timestamp).toDateString();
}
