import { Fragment, useState } from "react";
import { Button } from "@cosign/ui/Button";
import type { Message, SharedFile } from "./api";
import { Icon } from "./Icons";
export function safeLink(value: string) {
  try {
    const u = new URL(value);
    return /^https?:$/.test(u.protocol) && !u.username && !u.password
      ? u.href
      : null;
  } catch {
    return null;
  }
}
export { editMentions } from "./mentionRanges";
export function RichText({
  message,
  onPerson,
}: {
  message: Message;
  onPerson?: (id: string) => void;
}) {
  const [revealed, setRevealed] = useState(false);
  const body = message.body,
    mentions = (message.mentions ?? []).filter(
      (m) => m.start >= 0 && m.start + m.length <= body.length,
    );
  const links = [...body.matchAll(/https?:\/\/[^\s<>\uFFFC]+/gi)].map((m) => ({
    start: m.index!,
    text: m[0].replace(/[.,!?;:)]+$/, ""),
  }));
  const points = new Set([0, body.length]);
  for (const r of [...mentions, ...(message.textStyles ?? [])]) {
    points.add(r.start);
    points.add(r.start + r.length);
  }
  for (const r of links) {
    points.add(r.start);
    points.add(r.start + r.text.length);
  }
  const positions = [...points]
    .filter((n) => n >= 0 && n <= body.length)
    .sort((a, b) => a - b);
  return (
    <div className="message-body">
      {positions.slice(0, -1).map((start, i) => {
        const end = positions[i + 1],
          mention = mentions.find(
            (m) => m.start <= start && m.start + m.length > start,
          );
        if (mention) {
          if (start !== mention.start) return null;
          return (
            <Button
              key={start}
              variant="quietPlain"
              size="media"
              className="mention"
              onClick={() => onPerson?.(mention.recipient)}
            >
              @
              {mention.name ??
                (body
                  .slice(start, mention.start + mention.length)
                  .replace(/^@/, "") ||
                  "Signal member")}
            </Button>
          );
        }
        const styles = (message.textStyles ?? [])
            .filter((r) => r.start <= start && r.start + r.length >= end)
            .map((r) => r.style),
          link = links.find(
            (r) => r.start <= start && r.start + r.text.length >= end,
          );
        let text = <>{body.slice(start, end)}</>;
        if (link && safeLink(link.text))
          text = (
            <a
              href={safeLink(link.text)!}
              target="_blank"
              rel="noopener noreferrer"
            >
              {text}
            </a>
          );
        if (styles.includes("MONOSPACE")) text = <code>{text}</code>;
        if (styles.includes("BOLD")) text = <strong>{text}</strong>;
        if (styles.includes("ITALIC")) text = <em>{text}</em>;
        if (styles.includes("STRIKETHROUGH")) text = <s>{text}</s>;
        if (styles.includes("SPOILER") && !revealed)
          text = (
            <Button
              variant="quietPlain"
              size="media"
              className="spoiler"
              aria-label="Reveal spoiler"
              onClick={() => setRevealed(true)}
            >
              Spoiler
            </Button>
          );
        return <Fragment key={start}>{text}</Fragment>;
      })}
    </div>
  );
}
export const fileSize = (bytes: number) =>
  bytes >= 1048576
    ? (bytes / 1048576).toFixed(1) + " MB"
    : Math.max(1, Math.round(bytes / 1024)) + " KB";
export function SharedFiles({ files }: { files: SharedFile[] }) {
  return (
    <div className="shared-files">
      {files.map((f) => (
        <div key={f.id} className="file-attachment">
          {!f.photoId && f.mime.startsWith("video/") ? (
            <video controls preload="metadata" src={f.url + "?inline=1"} />
          ) : !f.photoId && f.mime.startsWith("audio/") ? (
            <audio controls preload="metadata" src={f.url + "?inline=1"} />
          ) : null}
          <a href={f.url} download={f.name} className="file-card">
            <span className="file-symbol">
              <Icon name={f.mime.startsWith("image/") ? "image" : "file"} />
            </span>
            <span>
              <strong>{f.name}</strong>
              <small>{fileSize(f.size)} · Download</small>
            </span>
            <Icon name="download" />
          </a>
        </div>
      ))}
    </div>
  );
}
export function LinkPreviews({ message }: { message: Message }) {
  const explicit = message.previews ?? [],
    fallback = [...message.body.matchAll(/https?:\/\/[^\s<>]+/g)]
      .slice(0, 3)
      .map((m) => ({
        url: m[0].replace(/[.,!?;:)]+$/, ""),
        title: "",
        description: "",
        image: undefined,
      }));
  const previews = explicit.length ? explicit : fallback;
  return (
    <>
      {previews
        .filter((p) => safeLink(p.url))
        .map((p, i) => (
          <a
            className="link-preview"
            key={i}
            href={safeLink(p.url)!}
            target="_blank"
            rel="noopener noreferrer"
          >
            <span className="link-host">{new URL(p.url).hostname}</span>
            <strong>{p.title || p.url}</strong>
            {p.description && <span>{p.description}</span>}
            {p.image && <img src={p.image} alt="Link preview" loading="lazy" />}
          </a>
        ))}
    </>
  );
}
