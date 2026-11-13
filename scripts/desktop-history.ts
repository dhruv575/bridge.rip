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
  };
}
