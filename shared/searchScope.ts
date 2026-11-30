// Canonical opaque scope keys also bind encrypted search snapshots to their scope.
export function searchScopeKey(group?: string, groups?: string[]) {
  return group ?? (groups ? JSON.stringify([...new Set(groups)].sort()) : "");
}
export function scopeGroups(scope: string): string[] | undefined {
  return scope.startsWith("[")
    ? JSON.parse(scope)
    : scope
      ? [scope]
      : undefined;
}
export function searchScopeParams(scope: string) {
  return scope.startsWith("[")
    ? "groups=" + encodeURIComponent(scope)
    : scope
      ? "group=" + encodeURIComponent(scope)
      : "";
}
