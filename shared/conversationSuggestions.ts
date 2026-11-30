import type { Group } from "./types";
export function conversationSuggestions(groups: Group[]) {
  return [...groups]
    .sort(
      (a, b) =>
        Number(!!b.unread) - Number(!!a.unread) ||
        (b.updated ?? 0) - (a.updated ?? 0) ||
        a.name.localeCompare(b.name),
    )
    .slice(0, 8);
}
