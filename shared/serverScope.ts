import type { Group } from "./types";
export type ServerScope = {
  channels: string[];
  people: { id: string; number?: string | null }[];
};
// Presentation scope only. API authorization is always account + current Signal membership.
export function belongsToServer(id: string, server?: ServerScope) {
  if (!server) return false;
  return id.startsWith("dm:")
    ? server.people.some(
        (p) => p.id === id.slice(3) || p.number === id.slice(3),
      )
    : server.channels.includes(id);
}
export function serverConversations(groups: Group[], server?: ServerScope) {
  return groups.filter((g) => belongsToServer(g.id, server));
}
