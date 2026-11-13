import { z } from "zod";
import type { Store, User } from "./store.ts";
import { recordReaction } from "./message-context.ts";
import { ingest } from "./ingest.ts";

export const historyBatch = z.object({
  account: z.string().min(1).max(100),
  contacts: z
    .array(
      z.object({
        recipient: z.string().min(1).max(100),
        name: z.string().min(1).max(200),
      }),
    )
    .max(1000)
    .optional(),
  messages: z
    .array(
      z.object({
        group: z.string().min(1).max(256),
        sender: z.string().min(1).max(100),
        senderName: z.string().max(200).optional(),
        body: z.string().max(20000),
        timestamp: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
        outgoing: z.boolean(),
        quote: z
          .object({
            id: z.number().int().positive(),
            author: z.string().min(1).max(100),
          })
          .optional(),
        reactions: z
          .array(
            z.object({
              reactor: z.string().min(1).max(100),
              emoji: z.string().min(1).max(40),
              timestamp: z.number().int().positive(),
              removed: z.boolean().optional(),
            }),
          )
          .max(1000)
          .optional(),
        mentions: z
          .array(
            z.object({
              start: z.number().int().nonnegative(),
              length: z.number().int().positive(),
              uuid: z.string().max(100),
            }),
          )
          .max(200)
          .optional(),
        textStyles: z
          .array(
            z.object({
              start: z.number().int().nonnegative(),
              length: z.number().int().positive(),
              style: z.string().max(30),
            }),
          )
          .max(200)
          .optional(),
        previews: z
          .array(
            z.object({
              url: z.string().max(4096),
              title: z.string().max(500).default(""),
              description: z.string().max(2000).optional(),
            }),
          )
          .max(5)
          .optional(),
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
    for (const c of input.contacts ?? [])
      if (store.peer(user.id, c.recipient))
        store.db
          .prepare(
            "INSERT INTO sender_names VALUES(?,?,?) ON CONFLICT(user_id,sender) DO UPDATE SET name=excluded.name",
          )
          .run(user.id, c.recipient, c.name);
    for (const m of input.messages) {
      const direct = m.group.startsWith("dm:");
      if (
        direct &&
        !m.outgoing &&
        store.peer(user.id, m.sender)?.recipient !== m.group.slice(3)
      )
        throw Object.assign(
          new Error("History sender does not match this direct conversation"),
          { statusCode: 400 },
        );
      const message = {
        message: m.body,
        timestamp: m.timestamp,
        ...(direct
          ? { destinationUuid: m.group.slice(3) }
          : { groupInfo: { groupId: m.group } }),
        quote: m.quote,
        mentions: m.mentions,
        textStyles: m.textStyles,
        previews: m.previews,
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
      if (id) {
        for (const r of m.reactions ?? [])
          recordReaction(
            store,
            id,
            r.reactor,
            r.emoji,
            !!r.removed,
            r.timestamp,
          );
        imported++;
      } else skipped++;
    }
    store.db.exec("COMMIT");
  } catch (e) {
    store.db.exec("ROLLBACK");
    throw e;
  }
  return { imported, skipped };
}
