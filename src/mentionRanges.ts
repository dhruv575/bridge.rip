import type { Mention } from "./api";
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
