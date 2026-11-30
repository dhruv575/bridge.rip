import { PrivateImage, PrivatePlayer, PrivateDownload } from "./PrivateMedia";
import { decodeVaultResponse } from "./webVault";
import { SkeletonBlock } from "@bridge/ui/SkeletonBlock";
import { Fragment, useState, useEffect, useRef } from "react";
import { Button } from "@bridge/ui/Button";
import type { Message, SharedFile } from "../shared/types";
import { Icon } from "./Icons";
import { HighlightedEmojiText } from "./Emoji";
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
export { editMentions } from "../shared/mentionRanges";
export function RichText({
  message,
  onPerson,
  highlight,
}: {
  message: Message;
  onPerson?: (id: string) => void;
  highlight?: string;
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
        let text = <HighlightedEmojiText query={highlight}>{body.slice(start, end)}</HighlightedEmojiText>;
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
const fileTypeLabel = (file: SharedFile) => {
  const extension = file.name.split(".").pop()?.toUpperCase();
  if (file.mime === "application/pdf" || extension === "PDF") return "PDF";
  if (/word|officedocument\.wordprocessingml/.test(file.mime) || ["DOC", "DOCX", "RTF"].includes(extension ?? "")) return "Document";
  if (/excel|spreadsheet|csv/.test(file.mime) || ["CSV", "XLS", "XLSX"].includes(extension ?? "")) return "Spreadsheet";
  if (/powerpoint|presentation/.test(file.mime) || ["PPT", "PPTX", "KEY"].includes(extension ?? "")) return "Presentation";
  if (/zip|gzip|compressed|archive|x-7z|rar/.test(file.mime) || ["ZIP", "GZ", "RAR", "7Z", "TAR"].includes(extension ?? "")) return "Archive";
  if (file.mime.startsWith("text/") || ["TXT", "MD", "JSON", "YAML", "YML"].includes(extension ?? "")) return "Text";
  return extension && extension.length <= 5 ? extension : "File";
};
export function SharedFiles({ files }: { files: SharedFile[] }) {
  return (
    <div className="shared-files">
      {files.map((f) => (
        <div key={f.id} className="file-attachment">
          {!f.photoId && f.mime.startsWith("video/") ? (
            <PrivatePlayer kind="video" url={f.url} />
          ) : !f.photoId && f.mime.startsWith("audio/") ? (
            <PrivatePlayer kind="audio" url={f.url} />
          ) : null}
          <PrivateDownload href={f.url} download={f.name} className="file-card" aria-label={`Download ${f.name}`}>
            <span className="file-symbol" aria-hidden="true">
              <Icon name="file" />
              <span>{fileTypeLabel(f).slice(0, 4)}</span>
            </span>
            <span className="file-copy">
              <strong>{f.name}</strong>
              <small>{fileTypeLabel(f)} · {fileSize(f.size)}</small>
            </span>
            <span className="file-download" aria-hidden="true"><Icon name="download" /></span>
          </PrivateDownload>
        </div>
      ))}
    </div>
  );
}
type LinkMetadata = { url: string; title?: string; description?: string; image?: string };
let activePreviewReads = 0;
const previewReadQueue: Array<() => void> = [];
function previewRead(url: string, signal: AbortSignal, body?: unknown) {
  return new Promise<Response>((resolve, reject) => {
    const start = () => {
      if (signal.aborted) { drain(); reject(signal.reason); return; }
      activePreviewReads++;
      fetch(url, { signal, ...(body ? { method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(body) } : {}) }).then(resolve, reject).finally(() => {
        activePreviewReads--;
        drain();
      });
    };
    const cancel = () => {
      const index = previewReadQueue.indexOf(start);
      if (index >= 0) previewReadQueue.splice(index, 1);
      reject(signal.reason);
    };
    signal.addEventListener("abort", cancel, { once: true });
    const drain = () => {
      while (activePreviewReads < 4 && previewReadQueue.length) previewReadQueue.shift()?.();
    };
    if (activePreviewReads < 4) start(); else previewReadQueue.push(start);
  });
}
export function LinkCard({ preview, messageId }: { preview: LinkMetadata; messageId: string }) {
  const card = useRef<HTMLAnchorElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const observer = new IntersectionObserver(entries => {
      if (entries.some(e => e.isIntersecting)) { setVisible(true); observer.disconnect(); }
    }, { rootMargin:"200px" });
    if (card.current) observer.observe(card.current);
    return () => observer.disconnect();
  }, []);
  const [metadata, setMetadata] = useState<LinkMetadata>(preview);
  const [loading, setLoading] = useState(!preview.image);
  const [failedImage, setFailedImage] = useState(false);
  const [imageReady, setImageReady] = useState(false);
  useEffect(() => {
    setMetadata(preview); setFailedImage(false); setImageReady(false);
    if (preview.image || !messageId || !visible) { setLoading(false); return; }
    setLoading(true);
    const abort = new AbortController();
    void previewRead("/api/link-preview", abort.signal, {messageId, url:preview.url})
      .then(async response => { if (!response.ok) return; const envelope = decodeVaultResponse(await response.json()); const data = JSON.parse(envelope.payload); if (!abort.signal.aborted) setMetadata({ ...preview, title: data.title || preview.title, description: data.description || preview.description, image: data.image }); })
      .catch(() => {})
      .finally(() => { if (!abort.signal.aborted) setLoading(false); });
    return () => abort.abort();
  }, [messageId, preview.url, preview.title, preview.description, preview.image, visible]);
  return <a ref={card} className="link-preview" href={safeLink(preview.url) ?? undefined} target="_blank" rel="noopener noreferrer" aria-busy={loading || undefined}>
    <span className="link-copy"><span className="link-host">{new URL(preview.url).hostname.replace(/^www\./, "")}</span>
      <strong>{metadata.title || new URL(preview.url).hostname}</strong>
      {metadata.description ? <span className="link-description">{metadata.description}</span> : loading ? <SkeletonBlock className="link-text-skeleton" corners="sm" /> : <span className="link-description">{new URL(preview.url).pathname === "/" ? "Open website" : new URL(preview.url).pathname}</span>}
    </span>
    {loading ? <SkeletonBlock className="link-image-skeleton" corners="lg" /> : metadata.image && !failedImage ? <span className="link-media">
      {!imageReady && <SkeletonBlock className="link-image-skeleton" corners="lg" />}
      <PrivateImage className={imageReady ? "is-ready" : ""} src={metadata.image} alt="" loading="eager" decoding="async" onLoad={() => setImageReady(true)} onError={() => setFailedImage(true)} />
    </span> : null}
  </a>;
}
export function LinkPreviews({ message }: { message: Message }) {
  const explicit = message.previews ?? [];
  const urls = [...new Set([...message.body.matchAll(/https?:\/\/[^\s<>]+/g)].map(match => match[0].replace(/[.,!?;:)]+$/, "")))];
  const previews = [...explicit, ...urls.filter(url => !explicit.some(preview => preview.url === url)).map(url => ({ url }))].slice(0,3);
  return <>{previews.filter(preview => safeLink(preview.url)).map(preview => <LinkCard key={preview.url} preview={preview} messageId={message.id} />)}</>;
}
