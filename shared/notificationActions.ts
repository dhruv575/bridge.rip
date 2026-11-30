import type { ChatStore, PendingSend } from "./chatStore";
import type { Message } from "./types";

type Action = {
  identifier: string;
  action: string;
  data?: Record<string, unknown>;
  text?: string;
};
type Context = {
  account: string;
  current: () => boolean;
  request: (path: string, body?: unknown) => Promise<any>;
  store: () => ChatStore | undefined | null;
  digest: (input: string) => Promise<string>;
  open: (message: Message) => void;
  publish: (pending: PendingSend[]) => void;
  deliver: (pending: PendingSend) => Promise<void>;
};

/** Treat push data as an untrusted pointer; fetch and authorize the canonical message. */
export async function handleNotificationAction(
  action: Action,
  context: Context,
) {
  const { data } = action;
  if (!context.current()) return;
  if (
    !data ||
    data.account !== context.account ||
    typeof data.message !== "string" ||
    !/^[a-f0-9]{64}$/.test(data.message)
  )
    throw Error("This notification is no longer available.");
  const message: Message = await context.request("/message/" + data.message);
  if (!context.current()) return;
  if (!message.groupId)
    throw Error("This conversation is no longer available.");
  context.open(message);
  if (action.action === "read") {
    await context.request("/read", {
      group: message.groupId,
      through: message.timestamp,
    });
    return;
  }
  if (action.action !== "reply" || !action.text?.trim()) return;
  const body = action.text.trim();
  if (body.length > 10000)
    throw Error("Your reply is too long. Open the conversation to edit it.");
  const store = context.store();
  if (!store) throw Error("Unlock history before sending your reply.");
  const hash = await context.digest(
    [context.account, action.identifier, data.message, body].join(":"),
  );
  const id = `${hash.slice(0, 8)}-${hash.slice(8, 12)}-4${hash.slice(13, 16)}-a${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
  await store.ready;
  if (!context.current()) return;
  let pending = store.pending().find((item) => item.id === id);
  if (!pending) {
    // A repeated OS action may already have succeeded before the process stopped.
    const receipt = await context.request(
      "/messages/status?group=" +
        encodeURIComponent(message.groupId) +
        "&requestId=" +
        id,
    );
    if (!context.current() || receipt.state === "sent") return;
    pending = {
      id,
      group: message.groupId,
      body,
      uploads: [],
      mentions: [],
      reply: message,
      created: Date.now(),
      state: receipt.state === "unconfirmed" ? "unconfirmed" : "sending",
    };
    await store.enqueue(pending);
  }
  if (!context.current()) return;
  context.publish([...store.pending()]);
  await context.deliver(pending);
}
