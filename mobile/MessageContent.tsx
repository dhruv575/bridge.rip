import { MediaPlayer } from "./MediaPlayer";
import { MediaGallery } from "./MediaGallery";
import { PrivateImage } from "./PrivateImage";
import { nativeMedia } from "./vault";
import React from "react";
import { Image, Linking, View, StyleSheet } from "react-native";
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import { Body, Button } from "../vendor/cosign-ui/src/native";
import { colors } from "../vendor/cosign-ui/src/native/tokens";
import type { Message } from "../src/api";
const safe = (v: string) => {
  try {
    const u = new URL(v);
    return /^https?:$/.test(u.protocol) && !u.username && !u.password
      ? u.href
      : null;
  } catch {
    return null;
  }
};
const fileType = (name: string, mime: string) => {
  const ext = name.split(".").pop()?.toUpperCase();
  if (mime === "application/pdf" || ext === "PDF") return "PDF";
  if (/word|document/.test(mime) || ["DOC", "DOCX", "RTF"].includes(ext ?? ""))
    return "Document";
  if (
    /sheet|excel|csv/.test(mime) ||
    ["XLS", "XLSX", "CSV"].includes(ext ?? "")
  )
    return "Spreadsheet";
  if (
    /zip|archive|compressed/.test(mime) ||
    ["ZIP", "RAR", "7Z"].includes(ext ?? "")
  )
    return "Archive";
  if (mime.startsWith("text/") || ["TXT", "MD", "JSON"].includes(ext ?? ""))
    return "Text";
  return ext && ext.length < 6 ? ext : "File";
};
export function MessageContent({
  message,
  token,
  server,
  onError,
  onPerson,
}: {
  message: Message;
  token: string;
  server: string;
  onError: (s: string) => void;
  onPerson: (id: string) => void;
}) {
  const ranges = (message.mentions ?? []).filter(
      (m) => m.start >= 0 && m.start + m.length <= message.body.length,
    ),
    parts: React.ReactNode[] = [];
  let at = 0;
  const text = (body: string, key: string) =>
    body.split(/(https?:\/\/[^\s<>]+)/g).map((part, i) =>
      safe(part) ? (
        <Body
          key={key + i}
          style={s.link}
          accessibilityRole="link"
          onPress={() =>
            void Linking.openURL(safe(part)!).catch(() =>
              onError("Could not open link"),
            )
          }
        >
          {part}
        </Body>
      ) : (
        <React.Fragment key={key + i}>{part}</React.Fragment>
      ),
    );
  for (const mention of [...ranges].sort((a, b) => a.start - b.start)) {
    if (mention.start < at) continue;
    parts.push(...text(message.body.slice(at, mention.start), "t" + at));
    parts.push(
      <Body
        key={"m" + mention.start}
        style={s.mention}
        onPress={() => onPerson(mention.recipient)}
      >
        @{mention.name ?? "Signal member"}
      </Body>,
    );
    at = mention.start + mention.length;
  }
  parts.push(...text(message.body.slice(at), "tail"));
  return (
    <View style={s.content}>
      {message.body &&
      !(
        message.files?.length &&
        message.body === "[Attachment in Signal Desktop]"
      ) ? (
        <Body selectable style={s.text}>
          {parts}
        </Body>
      ) : null}
      {message.previews
        ?.filter((p) => safe(p.url))
        .map((p, i) => (
          <View key={i} style={s.preview}>
            {p.image ? (
              <PrivateImage
                source={{
                  uri: server + p.image,
                  headers: { Authorization: "Bearer " + token },
                }}
                style={s.previewImage}
                resizeMode="contain"
                accessibilityLabel="Link preview"
              />
            ) : null}
            <Body style={s.note}>{new URL(p.url).hostname}</Body>
            <Body
              style={{fontSize:16,lineHeight:22,fontFamily:"GeistSemibold"}}
              onPress={() =>
                void Linking.openURL(p.url).catch(() =>
                  onError("Could not open link"),
                )
              }
            >
              {p.title || p.url}
            </Body>
            {p.description ? (
              <Body numberOfLines={3} style={s.note}>
                {p.description}
              </Body>
            ) : null}

          </View>
        ))}
      {!!message.files?.some(
        (f) => f.mime.startsWith("image/") && !f.photoId,
      ) && (
        <MediaGallery
          server={server}
          token={token}
          context={{sender:message.outgoing?"You":message.senderName||message.sender,timestamp:message.timestamp,caption:message.body}}
          photos={message.files
            .filter((f) => f.mime.startsWith("image/") && !f.photoId)
            .map((f) => ({ id: f.id, url: "", originalUrl:f.url, originalMime:f.mime, width: 1, height: 1 }))}
        />
      )}
      {message.files
        ?.filter((f) => /^(video|audio)\//.test(f.mime))
        .map((f) => (
          <MediaPlayer key={f.id} file={f} server={server} token={token} context={{sender:message.outgoing?"You":message.senderName||message.sender,timestamp:message.timestamp,caption:message.body}} />
        ))}
      {message.files
        ?.filter((f) => !/^(image|video|audio)\//.test(f.mime))
        .map((f) => (
          <Button
            key={f.id}
            row
            title={"Download " + f.name}
            style={s.file}
            onPress={() =>
              void (async () => {
                const root = FileSystem.cacheDirectory;
                if (!root) throw Error("File storage unavailable");
                const dest =
                  root + f.id + "-" + f.name.replace(/[\\/:\x00-\x1f]/g, "_");
                try {
                  const file = await nativeMedia(server, f.url, token);
                  await FileSystem.writeAsStringAsync(dest, file.base64, {
                    encoding: FileSystem.EncodingType.Base64,
                  });
                  if (!(await Sharing.isAvailableAsync()))
                    throw Error("File sharing unavailable");
                  await Sharing.shareAsync(dest, {
                    mimeType: f.mime,
                    dialogTitle: f.name,
                  });
                } finally {
                  await FileSystem.deleteAsync(dest, { idempotent: true });
                }
              })().catch((e) => onError(e.message))
            }
          >
            <View style={s.fileRow}>
              <View style={s.fileBadge}>
                <Body style={s.fileBadgeText}>
                  {fileType(f.name, f.mime).slice(0, 4)}
                </Body>
              </View>
              <View style={s.fileCopy}>
                <Body style={s.filename}>{f.name}</Body>
                <Body style={s.note}>
                  {fileType(f.name, f.mime)} ·{" "}
                  {Math.max(1, Math.round(f.size / 1024))} KB
                </Body>
              </View>
            </View>
          </Button>
        ))}
    </View>
  );
}
const s = StyleSheet.create({
  content: { gap: 6 },
  text: { fontSize: 16, lineHeight: 22 },
  link: { color: "#74b5ff" },
  mention: { color: colors.accent, backgroundColor: colors.accentSubtle },
  preview: {

    padding: 12,
    borderRadius: 14,
    backgroundColor: "#444446",
    gap: 6,
    marginVertical: 6,
  },
  previewImage: {
    width: "100%",
    height: 170,
    marginTop: 0,
    borderRadius: 8,
    backgroundColor: colors.surfaceSubtle,
  },
  note: { fontSize: 11, color: colors.muted },
  file: {
    padding: 12,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 9,
    justifyContent: "flex-start",
    backgroundColor: colors.background,
  },
  fileRow: { flexDirection: "row", alignItems: "center", flex: 1, gap: 10 },
  fileCopy: { flex: 1, gap: 2 },
  fileBadge: {
    width: 36,
    height: 40,
    borderRadius: 6,
    alignItems: "center",
    justifyContent: "flex-end",
    paddingBottom: 5,
    backgroundColor: colors.surfaceSubtle,
  },
  fileBadgeText: {
    color: colors.accent,
    fontSize: 8,
    fontFamily: "GeistSemibold",
  },
  filename: { fontSize: 13, fontFamily: "GeistMedium" },
});
