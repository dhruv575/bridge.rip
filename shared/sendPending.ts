import type { Message } from "./types";
import type { ChatStore, PendingSend } from "./chatStore";
export async function sendPending(
  p: PendingSend,
  store: ChatStore,
  request: (
    body: unknown,
  ) => Promise<{ message?: Message | null; timestamp: number }>,
  current: () => boolean,
  changed: () => void,
  confirmed: (m?: Message | null) => void,
) {
  try {
    await store.status(p.id, "sending");
    if (!current()) return;
    changed();
    const result = await request({
      group: p.group,
      body: p.body,
      requestId: p.id,
      uploads: p.uploads.map((f) => f.id),
      mentions: p.mentions,
      replyTo: p.reply?.id,
    });
    if (!current()) return;
    confirmed(result.message);
    await store.remove(p.id);
    if (current()) changed();
  } catch (e) {
    if (!current()) return;
    const status = (e as { status?: number }).status;
    await store
      .status(
        p.id,
        status && status >= 400 && status < 500 && status !== 409
          ? "failed"
          : "unconfirmed",
        (e as Error).message,
      )
      .catch(() => {});
    if (current()) changed();
  }
}
