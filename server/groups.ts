import { z } from "zod";

// signal-cli 0.14.10 ListGroupsCommand.JsonGroup. A synced group can have
// no title yet; it must not prevent every other group from being discovered.
const groups = z.array(
  z.object({
    id: z.string().min(1).max(256),
    name: z.string().nullish(),
    isMember: z.boolean(),
    isBlocked: z.boolean().optional(),
    isTerminated: z.boolean().optional(),
    messageExpirationTime: z.number().int().nonnegative().optional(),
    description: z.string().nullish(),
    members: z
      .array(
        z.object({
          uuid: z.string().nullish(),
          number: z.string().nullish(),
          isAdmin: z.boolean().optional(),
          label: z.string().nullish(),
        }),
      )
      .default([]),
  }),
);

export function parseGroups(value: unknown) {
  const result = groups.safeParse(value);
  if (!result.success) {
    // Describe shape failures only: never log names, IDs, members or payloads.
    const fields = [
      ...new Set(
        result.error.issues.map(
          (i) =>
            `${i.path.filter((p) => typeof p === "string").join(".") || "response"}:${i.code}`,
        ),
      ),
    ].join(", ");
    throw Object.assign(
      new Error(`Signal group sync returned an unexpected format (${fields}).`),
      { statusCode: 502 },
    );
  }
  return result.data.map((g) => ({
    ...g,
    name: g.name?.trim() || "Unnamed Signal group",
  }));
}
