import emojiRegex from "emoji-regex";

/** Keeps emoji on the color-emoji font without changing surrounding typography. */
export function Emoji({ children }: { children: string }) {
  return <span className="apple-emoji" aria-hidden="true">{children}</span>;
}

export function EmojiText({ children }: { children: string }) {
  const regex = emojiRegex();
  const pieces: Array<string | { emoji: string }> = [];
  let cursor = 0;
  for (const match of children.matchAll(regex)) {
    if (match.index! > cursor) pieces.push(children.slice(cursor, match.index));
    pieces.push({ emoji: match[0] });
    cursor = match.index! + match[0].length;
  }
  if (cursor < children.length) pieces.push(children.slice(cursor));
  return <>{pieces.map((piece, index) =>
    typeof piece === "string" ? piece : <Emoji key={index}>{piece.emoji}</Emoji>,
  )}</>;
}
