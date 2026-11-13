// Pure conversion: desktop-only metadata and profile keys never leave this process.
export function convertDesktopMessage(
  m: any,
  group: string,
  account: string,
  senderName?: string,
) {
  if (
    !["incoming", "outgoing"].includes(m.type) ||
    m.isViewOnce ||
    m.deletedForEveryone ||
    m.deletedForEveryoneByAdminAci ||
    m.isErased
  )
    return;
  const outgoing = m.type === "outgoing";
  const sender = outgoing
    ? account
    : (m.sourceServiceId ?? m.sourceUuid ?? m.source);
  const timestamp = m.sent_at;
  if (
    typeof sender !== "string" ||
    !Number.isSafeInteger(timestamp) ||
    timestamp <= 0
  )
    return;
  const expiresInSeconds = Math.max(0, Number(m.expireTimer) || 0);
  if (expiresInSeconds && timestamp + expiresInSeconds * 1000 <= Date.now())
    return;
  if (m.expires_at && m.expires_at <= Date.now()) return;
  let body = typeof m.body === "string" ? m.body : "";
  if (!body && (m.attachments?.length || m.hasAttachments))
    body = "[Attachment in Signal Desktop]";
  if (!body && m.sticker) body = "[Sticker]";
  if (!body) return;
  return {
    group,
    sender,
    senderName: senderName?.slice(0, 200),
    body: body.slice(0, 20000),
    timestamp,
    outgoing,
    expiresInSeconds,
    quote:
      m.quote &&
      Number.isSafeInteger(m.quote.id) &&
      typeof m.quote.author === "string"
        ? { id: m.quote.id, author: m.quote.author }
        : undefined,
    reactions: (m.reactions ?? [])
      .filter(
        (r: any) =>
          typeof r.reactor === "string" &&
          typeof r.emoji === "string" &&
          r.emoji.length <= 40,
      )
      .map((r: any) => ({
        reactor: r.reactor,
        emoji: r.emoji,
        timestamp: Number.isSafeInteger(r.timestamp) ? r.timestamp : timestamp,
        removed: !!r.removed,
      })),
    mentions: (m.bodyRanges ?? [])
      .filter((r: any) => r.mentionAci)
      .map((r: any) => ({
        start: r.start,
        length: r.length,
        uuid: r.mentionAci,
      })),
    textStyles: (m.bodyRanges ?? [])
      .filter((r: any) => r.style)
      .map((r: any) => ({
        start: r.start,
        length: r.length,
        style:
          typeof r.style === "string"
            ? r.style
            : (
                {
                  1: "BOLD",
                  2: "ITALIC",
                  3: "SPOILER",
                  4: "STRIKETHROUGH",
                  5: "MONOSPACE",
                } as Record<number, string>
              )[r.style],
      }))
      .filter((r: any) => r.style),
    previews: (m.preview ?? [])
      .filter((p: any) => typeof p.url === "string")
      .slice(0, 5)
      .map((p: any) => ({
        url: p.url,
        title: String(p.title ?? "").slice(0, 500),
        description: String(p.description ?? "").slice(0, 2000),
      })),
  };
}
