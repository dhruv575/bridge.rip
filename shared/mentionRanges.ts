import type { Mention } from "./types";
export function editMentions(
  before: string,
  after: string,
  mentions: Mention[],
) {
  let start = 0;
  while (
    start < before.length &&
    start < after.length &&
    before[start] === after[start]
  )
    start++;
  let end = before.length,
    newEnd = after.length;
  while (
    end > start &&
    newEnd > start &&
    before[end - 1] === after[newEnd - 1]
  ) {
    end--;
    newEnd--;
  }
  return mentions.flatMap((m) =>
    m.start + m.length <= start
      ? [m]
      : m.start >= end
        ? [{ ...m, start: m.start + after.length - before.length }]
        : [],
  );
}

/** UTF-16 offsets match both text inputs and Signal mention ranges. */
export function mentionAt(text: string, start: number, end = start) {
  if (start !== end) return null;
  const match = /(?:^|\s)@([^\s@]*)$/.exec(text.slice(0, start));
  return match
    ? { start: start - match[1].length - 1, end: start, query: match[1] }
    : null;
}
