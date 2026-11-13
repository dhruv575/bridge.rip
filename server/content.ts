export function safeUrl(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 4096) return null;
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) &&
      !url.username &&
      !url.password
      ? url.href
      : null;
  } catch {
    return null;
  }
}
export function contentMeta(message: any) {
  const body = typeof message.message === "string" ? message.message : "";
  const ranges = (list: any) =>
    Array.isArray(list)
      ? list
          .filter(
            (r) =>
              Number.isInteger(r?.start) &&
              Number.isInteger(r?.length) &&
              r.start >= 0 &&
              r.length > 0 &&
              r.start + r.length <= body.length,
          )
          .slice(0, 200)
      : [];
  return {
    mentions: ranges(message.mentions)
      .map((r: any) => ({
        start: r.start,
        length: r.length,
        recipient: r.uuid ?? r.recipient ?? r.number,
      }))
      .filter(
        (r: any) =>
          typeof r.recipient === "string" && r.recipient.length <= 100,
      ),
    textStyles: ranges(message.textStyles)
      .map((r: any) => ({ start: r.start, length: r.length, style: r.style }))
      .filter((r: any) =>
        ["BOLD", "ITALIC", "SPOILER", "STRIKETHROUGH", "MONOSPACE"].includes(
          r.style,
        ),
      ),
    previews: (Array.isArray(message.previews) ? message.previews : [])
      .slice(0, 5)
      .filter((p: any) => safeUrl(p.url))
      .map((p: any) => ({
        url: safeUrl(p.url)!,
        title: typeof p.title === "string" ? p.title.slice(0, 500) : "",
        description:
          typeof p.description === "string" ? p.description.slice(0, 2000) : "",
      })),
  };
}
