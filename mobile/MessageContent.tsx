import React from "react";
import { Linking, View, StyleSheet } from "react-native";
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import { Body, Button } from "../vendor/cosign-ui/src/native";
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
            <Body style={s.note}>{new URL(p.url).hostname}</Body>
            <Body style={s.link} onPress={() => void Linking.openURL(p.url)}>
              {p.title || p.url}
            </Body>
            {p.description ? <Body style={s.note}>{p.description}</Body> : null}
          </View>
        ))}
      {message.files?.map((f) => (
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
                const result = await FileSystem.downloadAsync(
                  server + f.url,
                  dest,
                  { headers: { Authorization: "Bearer " + token } },
                );
                if (result.status !== 200) throw Error("File unavailable");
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
          <View>
            <Body style={s.filename}>{f.name}</Body>
            <Body style={s.note}>
              {Math.max(1, Math.round(f.size / 1024))} KB · Download / open
            </Body>
          </View>
        </Button>
      ))}
    </View>
  );
}
const s = StyleSheet.create({
  content: { gap: 6 },
  text: { fontSize: 15, lineHeight: 23 },
  link: { color: "#1264a3" },
  mention: { color: "#1264a3", backgroundColor: "#e6f2fb" },
  preview: {
    borderLeftWidth: 3,
    borderLeftColor: "#ddd",
    paddingLeft: 12,
    gap: 4,
    marginVertical: 6,
  },
  note: { fontSize: 11, color: "#777" },
  file: {
    padding: 12,
    borderWidth: 1,
    borderColor: "#ddd",
    borderRadius: 7,
    justifyContent: "flex-start",
  },
  filename: { fontSize: 13, fontFamily: "GeistMedium" },
});
