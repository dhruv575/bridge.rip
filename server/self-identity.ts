import type { parseGroups } from "./groups.ts";

// Match authenticated Signal identifiers only, never display names.
export function ownSignalIds(account: string, groups: ReturnType<typeof parseGroups>): string[] {
  const ids = new Set([account]);
  for (const group of groups) for (const member of group.members) {
    if (member.number === account || member.uuid === account) {
      if (member.uuid) ids.add(member.uuid);
      if (member.number) ids.add(member.number);
    }
  }
  return [...ids];
}
