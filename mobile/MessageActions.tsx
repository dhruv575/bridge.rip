import React, { useRef, useState } from "react";
import { View } from "react-native";
import * as Crypto from "expo-crypto";
import { Body, Button, TextField } from "../vendor/cosign-ui/src/native";
import type { Message } from "../src/api";
export function NativeMessageActions({
  message: m,
  request,
  onReply,
  onRefresh,
}: {
  message: Message;
  request: (path: string, data?: unknown, method?: string) => Promise<any>;
  onReply: () => void;
  onRefresh: () => Promise<void>;
}) {
  const [open, setOpen] = useState(false),
    [emoji, setEmoji] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const pending = useRef<{ key: string; id: string } | null>(null);
  async function react(value: string, remove = false) {
    if (busy) return;
    const key = value + remove;
    pending.current =
      pending.current?.key === key
        ? pending.current
        : { key, id: Crypto.randomUUID() };
    setBusy(true);
    setError("");
    try {
      await request("/messages/" + m.id + "/reactions", {
        emoji: value,
        remove,
        requestId: pending.current.id,
      });
      pending.current = null;
      setOpen(false);
      await onRefresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <View style={{ gap: 4 }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 4 }}>
        {m.reactions?.map((r) => (
          <Button
            key={r.emoji}
            small
            quiet
            selected={r.mine}
            disabled={busy}
            title={r.emoji + " " + r.count + (r.mine ? " (you)" : "")}
            onPress={() => void react(r.emoji, r.mine)}
          />
        ))}
        <Button small quiet title="React" onPress={() => setOpen(!open)} />
        <Button small quiet title="Reply" onPress={onReply} />
        <Button
          small
          quiet
          title={m.saved ? "Saved" : "Save"}
          onPress={() =>
            void request("/saved/" + m.id, { state: "saved" }, "PUT")
              .then(onRefresh)
              .catch((e) => setError(e.message))
          }
        />
      </View>
      {open && (
        <>
          <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
            {[
              "\u{1f44d}",
              "\u2764\ufe0f",
              "\u{1f602}",
              "\u{1f389}",
              "\u{1f64f}",
              "\u{1f440}",
            ].map((e) => (
              <Button
                key={e}
                small
                quiet
                title={e}
                disabled={busy}
                onPress={() => void react(e)}
              />
            ))}
          </View>
          <TextField
            label="Custom emoji"
            value={emoji}
            onChangeText={setEmoji}
          />
          <Button
            small
            title="Add reaction"
            disabled={!emoji || busy}
            onPress={() => void react(emoji)}
          />
        </>
      )}
      {!!error && <Body accessibilityRole="alert">{error}</Body>}
    </View>
  );
}
