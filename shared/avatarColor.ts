// Stable across devices and name changes; direct conversation IDs carry a dm: prefix.
const palette = [
  "#465e91",
  "#825279",
  "#396e66",
  "#946136",
  "#68568f",
  "#3e708b",
  "#92545b",
  "#66713d",
];
export function avatarColor(identity: string) {
  const key = identity.replace(/^dm:/, "");
  let hash = 2166136261;
  for (const character of key)
    hash = Math.imul(hash ^ character.codePointAt(0)!, 16777619);
  return palette[(hash >>> 0) % palette.length];
}
