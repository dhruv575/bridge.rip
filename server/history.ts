import { z } from "zod";
import type { Store, User } from "./store.ts";
import { ingest } from "./ingest.ts";

export const historyBatch = z.object({
  account: z.string().min(1).max(100),
  messages: z
    .array(
      z.object({
        group: z.string().min(1).max(256),
        sender: z.string().min(1).max(100),
        senderName: z.string().max(200).optional(),
        body: z.string().max(20000),
        timestamp: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
        outgoing: z.boolean(),
        expiresInSeconds: z
          .number()
          .int()
          .nonnegative()
          .max(31536000)
          .default(0),
      }),
    )
    .max(100),
});

export function importHistory(
  store: Store,
  user: User,
  input: z.infer<typeof historyBatch>,
) {
  if (!user.account || input.account !== user.account)
    throw Object.assign(
      new Error("History belongs to a different Signal account"),
      { statusCode: 403 },
    );
  if (input.messages.some((m) => !store.permitted(user.id, m.group)))
    throw Object.assign(
      new Error("Choose these chats before importing their history"),
      { statusCode: 403 },
    );
  let imported = 0,
    skipped = 0;
  store.db.exec("BEGIN");
  try {
    for (const m of input.messages) {
      const message = {
        message: m.body,
        timestamp: m.timestamp,
        groupInfo: { groupId: m.group },
        expiresInSeconds: m.expiresInSeconds,
      };
      const id = ingest(store, user.id, {
        account: user.account,
        envelope: {
          sourceUuid: m.sender,
          sourceName: m.senderName,
          ...(m.outgoing
            ? { syncMessage: { sentMessage: message } }
            : { dataMessage: message }),
        },
      });
      if (id) imported++;
      else skipped++;
    }
    store.db.exec("COMMIT");
  } catch (e) {
    store.db.exec("ROLLBACK");
    throw e;
  }
  return { imported, skipped };
}
